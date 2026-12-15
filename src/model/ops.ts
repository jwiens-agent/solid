// Model edit operations and site operations (PLAN §3.5, §3.13, §3.14; R5.6-R5.10, R6.4).
//
// Every function is pure: it reads a model (or rooms) and returns a new value, never
// mutating its input, and shares only unchanged (immutable) rooms with it. Rules that
// every operation keeps:
//   * It validates its arguments before it computes anything, and throws a RangeError
//     for a bad argument. Nothing is partly applied.
//   * It returns the SAME Model object when nothing changed (so `transact` adds no undo
//     step), and otherwise a NEW `rooms` array, because `deriveSurfaces` is memoized on
//     that array (T6). Operations that change only site data keep the same `rooms` array.
//   * Lengths are rounded to 1e-6 m after every operation, so float drift from the
//     0.3048 m grid cannot build up.
//   * Room ids that match no room are ignored by the list operations (move, delete,
//     duplicate), and rejected by the single-room operations (push, props, overrides).

import { round6 } from './geometry';
import { FACE_ORDER, faceBounds, faceNormal, createRoom, isFaceKey, isSurfaceType } from './room';
import type { RoomInit } from './room';
import { normalizeNorthAngle, sameSite, validateSite } from './site';
import { deriveSurfaces, surfaceId } from './surfaces';
import type { SurfaceSet } from './surfaces';
import type { FaceKey, Model, Room, Site, SurfaceType } from './types';

/** A room, or just its id. */
export type RoomRef = string | { readonly id: string };

function finite(name: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  return value;
}

function positive(name: string, value: unknown): number {
  const n = finite(name, value);
  if (n <= 0) throw new RangeError(`${name} must be greater than zero`);
  return n;
}

function idSet(refs: readonly RoomRef[]): Record<string, true> {
  if (!Array.isArray(refs)) throw new RangeError('Rooms must be a list');
  const out: Record<string, true> = Object.create(null);
  for (const ref of refs) {
    const id =
      typeof ref === 'string' ? ref : ref !== null && typeof ref === 'object' ? ref.id : '';
    if (typeof id !== 'string') throw new RangeError('A room reference must be an id or a room');
    out[id] = true;
  }
  return out;
}

function findRoom(model: Model, roomId: string): Room {
  const room = model.rooms.find((r) => r.id === roomId);
  if (!room) throw new RangeError(`No room with id ${String(roomId)}`);
  return room;
}

function withRooms(model: Model, rooms: Room[]): Model {
  return { ...model, rooms };
}

/** Replace rooms by id; same Model when no replacement is a different object. */
function replaceRooms(model: Model, replacements: Record<string, Room>): Model {
  let changed = false;
  const rooms = model.rooms.map((r) => {
    const next = Object.hasOwn(replacements, r.id) ? replacements[r.id]! : r;
    if (next !== r) changed = true;
    return next;
  });
  return changed ? withRooms(model, rooms) : model;
}

// ---------------------------------------------------------------- snapping

/**
 * Snap an absolute coordinate to the grid. The identity when `snap` is off.
 * The result is rounded to 1e-6 so 0.3048 m steps do not drift.
 */
export function snapValue(value: number, gridSize: number, snap: boolean): number {
  finite('Value', value);
  if (!snap) return value;
  positive('Grid size', gridSize);
  return round6(Math.round(value / gridSize) * gridSize);
}

function normalSign(face: FaceKey): 1 | -1 {
  const n = faceNormal(face);
  return n.x + n.y + n.z > 0 ? 1 : -1;
}

/**
 * The push distance for a drag: the distance along the face's outward normal that puts
 * the face's ABSOLUTE coordinate on the grid (R5.6). With snap off it is `rawDistance`.
 */
export function snapPushDistance(
  model: Model,
  roomId: string,
  face: FaceKey,
  rawDistance: number,
  gridSize: number,
  snap: boolean,
): number {
  if (!isFaceKey(face)) throw new RangeError(`Unknown face: ${String(face)}`);
  finite('Distance', rawDistance);
  if (!snap) return rawDistance;
  const room = findRoom(model, roomId);
  const sign = normalSign(face);
  const plane = faceBounds(room, face).plane;
  const target = snapValue(plane + sign * rawDistance, gridSize, true);
  return round6((target - plane) * sign);
}

// -------------------------------------------------------------------- push

type Dim = 'width' | 'depth' | 'height';

/** Which dimension a face changes, and with which sign, per unit of world movement. */
const FACE_DIM: Record<FaceKey, readonly [Dim, 1 | -1]> = {
  east: ['width', 1],
  west: ['width', -1],
  north: ['depth', 1],
  south: ['depth', -1],
  top: ['height', 1],
  bottom: ['height', -1],
};

/**
 * The partner set of a surface (D10): the surface itself and everything reachable over
 * partner links, breadth-first, starting with the surface. `pushFace` moves the whole set.
 */
export function partnerSet(
  set: SurfaceSet,
  roomId: string,
  face: FaceKey,
): { roomId: string; face: FaceKey }[] {
  const start = set.get(surfaceId(roomId, face));
  if (!start) throw new RangeError(`No surface ${roomId}:${face}`);
  const members: { roomId: string; face: FaceKey }[] = [];
  const seen: Record<string, true> = Object.create(null);
  const queue = [start];
  seen[start.id] = true;
  while (queue.length > 0) {
    const s = queue.shift()!;
    members.push({ roomId: s.roomId, face: s.face });
    for (const p of s.partners) {
      if (p.surfaceId in seen) continue;
      seen[p.surfaceId] = true;
      const next = set.get(p.surfaceId);
      if (next) queue.push(next);
    }
  }
  return members;
}

/**
 * Push a face by `distance` metres along its outward normal (positive grows the room,
 * negative pulls in).
 *
 * The partner set is the transitive closure of the face's partner links (D10, D29):
 * every face in it moves by the same world-space distance, so rooms that shared the
 * plane still share it. Partner links are geometric, so a type override changes nothing.
 * Clamp (R5.9): no affected room ends with a width, depth or height below `gridSize`;
 * the distance is cut back until the smallest one equals `gridSize` exactly, for all
 * moved faces together. (A dimension that already is below the grid may not shrink
 * further, but may grow.)
 */
export function pushFace(
  model: Model,
  roomId: string,
  face: FaceKey,
  distance: number,
  gridSize: number,
): Model {
  if (!isFaceKey(face)) throw new RangeError(`Unknown face: ${String(face)}`);
  finite('Distance', distance);
  const grid = positive('Grid size', gridSize);
  findRoom(model, roomId);
  const d = round6(distance);
  if (d === 0) return model;

  const set = deriveSurfaces(model);
  const start = set.get(surfaceId(roomId, face));
  if (!start) throw new RangeError(`No surface ${roomId}:${face}`);

  const members = partnerSet(set, roomId, face);
  return pushMembers(model, members, d * normalSign(face), grid);
}

/**
 * The move-and-clamp part of `pushFace` for a given member set: every face in `members` moves by
 * the same world-space `worldDelta` (cut back by the R5.9 clamp). Callers that captured the set
 * from an earlier model (Snap selection to grid) use it so only that set moves.
 */
export function pushMembers(
  model: Model,
  members: readonly { roomId: string; face: FaceKey }[],
  worldDelta: number,
  gridSize: number,
): Model {
  const grid = positive('Grid size', gridSize);
  finite('Distance', worldDelta);

  // Per room and dimension: how the size changes per unit of world movement.
  const coeff: Record<string, Record<Dim, number>> = Object.create(null);
  for (const m of members) {
    const c = (coeff[m.roomId] ??= { width: 0, depth: 0, height: 0 });
    const [dim, s] = FACE_DIM[m.face];
    c[dim] += s;
  }

  // Clamp the world movement so every affected dimension stays >= min(grid, current).
  let dw = worldDelta;
  let lo = -Infinity;
  let hi = Infinity;
  for (const room of model.rooms) {
    if (!Object.hasOwn(coeff, room.id)) continue;
    const c = coeff[room.id]!;
    for (const dim of ['width', 'depth', 'height'] as const) {
      const s = c[dim];
      if (s === 0) continue;
      const size = room[dim];
      const floor = Math.min(grid, size);
      if (s > 0) lo = Math.max(lo, (floor - size) / s);
      else hi = Math.min(hi, (size - floor) / -s);
    }
  }
  dw = round6(Math.min(Math.max(dw, lo), hi));
  if (dw === 0) return model;

  const replacements: Record<string, Room> = Object.create(null);
  for (const room of model.rooms) {
    if (!Object.hasOwn(coeff, room.id)) continue;
    let x0 = room.x;
    let x1 = room.x + room.width;
    let y0 = room.y;
    let y1 = room.y + room.depth;
    let z0 = room.base;
    let z1 = room.base + room.height;
    for (const m of members) {
      if (m.roomId !== room.id) continue;
      switch (m.face) {
        case 'east':
          x1 += dw;
          break;
        case 'west':
          x0 += dw;
          break;
        case 'north':
          y1 += dw;
          break;
        case 'south':
          y0 += dw;
          break;
        case 'top':
          z1 += dw;
          break;
        case 'bottom':
          z0 += dw;
          break;
      }
    }
    const next: Room = {
      ...room,
      x: round6(x0),
      y: round6(y0),
      base: round6(z0),
      width: round6(x1 - x0),
      depth: round6(y1 - y0),
      height: round6(z1 - z0),
    };
    if (
      next.x !== room.x ||
      next.y !== room.y ||
      next.base !== room.base ||
      next.width !== room.width ||
      next.depth !== room.depth ||
      next.height !== room.height
    ) {
      replacements[room.id] = next;
    }
  }
  return replaceRooms(model, replacements);
}

// ------------------------------------------------------- move / duplicate

/** Move whole rooms in x and y only (R5.7). Neighbours do not move. */
export function moveRooms(
  model: Model,
  rooms: readonly RoomRef[],
  offset: { x?: number; y?: number },
): Model {
  if (offset === null || typeof offset !== 'object') {
    throw new RangeError('Offset must be an object');
  }
  const dx =
    Object.hasOwn(offset, 'x') && offset.x !== undefined ? finite('Offset x', offset.x) : 0;
  const dy =
    Object.hasOwn(offset, 'y') && offset.y !== undefined ? finite('Offset y', offset.y) : 0;
  const ids = idSet(rooms);
  const replacements: Record<string, Room> = Object.create(null);
  for (const room of model.rooms) {
    if (!(room.id in ids)) continue;
    const x = round6(room.x + dx);
    const y = round6(room.y + dy);
    if (x !== room.x || y !== room.y) replacements[room.id] = { ...room, x, y };
  }
  return replaceRooms(model, replacements);
}

export interface DuplicateOptions {
  /** Id factory; defaults to crypto.randomUUID(). */
  newId?: () => string;
}

/**
 * Copies of `rooms` for adding to a model (§3.10): new ids, names `"<name> copy"`,
 * overrides kept, and the offset applied in x, y and z (z shifts the base elevation).
 * A zero offset gives the same coordinates. The copies share nothing with the input.
 * Add them with `addRooms`.
 */
export function duplicateRooms(
  rooms: readonly Room[],
  offset: { x?: number; y?: number; z?: number },
  options: DuplicateOptions = {},
): Room[] {
  if (!Array.isArray(rooms)) throw new RangeError('Rooms must be a list');
  if (offset === null || typeof offset !== 'object') {
    throw new RangeError('Offset must be an object');
  }
  const off = (axis: 'x' | 'y' | 'z'): number =>
    Object.hasOwn(offset, axis) && offset[axis] !== undefined
      ? finite(`Offset ${axis}`, offset[axis])
      : 0;
  const dx = off('x');
  const dy = off('y');
  const dz = off('z');
  const newId = options.newId ?? (() => crypto.randomUUID());
  // Build all copies first, so a bad room throws before any result exists.
  return rooms.map((r) =>
    createRoom({
      id: newId(),
      name: `${r.name} copy`,
      x: r.x + dx,
      y: r.y + dy,
      width: r.width,
      depth: r.depth,
      base: r.base + dz,
      height: r.height,
      typeOverrides: r.typeOverrides,
    }),
  );
}

// --------------------------------------------------------- add / delete

/**
 * Add rooms to the model. Each is rebuilt through `createRoom` (validated, rounded, and
 * copied, so the caller's objects stay theirs). Ids must be new. An empty list changes nothing.
 */
export function addRooms(model: Model, rooms: readonly (Room | RoomInit)[]): Model {
  if (!Array.isArray(rooms)) throw new RangeError('Rooms must be a list');
  if (rooms.length === 0) return model;
  const taken: Record<string, true> = Object.create(null);
  for (const r of model.rooms) taken[r.id] = true;
  const added = rooms.map((init) => {
    const room = createRoom(init);
    if (room.id in taken) throw new RangeError(`A room with id ${room.id} already exists`);
    taken[room.id] = true;
    return room;
  });
  return withRooms(model, [...model.rooms, ...added]);
}

export function addRoom(model: Model, room: Room | RoomInit): Model {
  return addRooms(model, [room]);
}

/** Remove rooms. Ids that match nothing are ignored. */
export function deleteRooms(model: Model, rooms: readonly RoomRef[]): Model {
  const ids = idSet(rooms);
  const kept = model.rooms.filter((r) => !(r.id in ids));
  return kept.length === model.rooms.length ? model : withRooms(model, kept);
}

// ------------------------------------------------------- room properties

export interface RoomProps {
  name?: string;
  base?: number;
  height?: number;
  width?: number;
  depth?: number;
}

const PROP_KEYS: readonly (keyof RoomProps)[] = ['name', 'base', 'height', 'width', 'depth'];

/**
 * Set a room's name, base elevation, height, width or depth. Width and depth grow
 * toward east and north (x and y stay). Sizes get the same clamp as `pushFace`: with
 * `gridSize`, a size is never cut below min(gridSize, its current value); without it, a
 * size must only be greater than zero. Unknown properties throw.
 */
export function setRoomProps(
  model: Model,
  roomId: string,
  props: RoomProps,
  gridSize?: number,
): Model {
  if (props === null || typeof props !== 'object') {
    throw new RangeError('Properties must be an object');
  }
  for (const key of Object.keys(props)) {
    if (!(PROP_KEYS as readonly string[]).includes(key)) {
      throw new RangeError(`Unknown room property: ${key}`);
    }
  }
  const grid = gridSize === undefined ? undefined : positive('Grid size', gridSize);
  const room = findRoom(model, roomId);
  const get = (key: keyof RoomProps): unknown =>
    Object.hasOwn(props, key) ? props[key] : undefined;

  const next: Room = { ...room };
  const name = get('name');
  if (name !== undefined) {
    if (typeof name !== 'string' || name.trim() === '') {
      throw new RangeError('Room name must be text that is not empty');
    }
    next.name = name;
  }
  const base = get('base');
  if (base !== undefined) next.base = round6(finite('Base elevation', base));
  for (const dim of ['width', 'depth', 'height'] as const) {
    const v = get(dim);
    if (v === undefined) continue;
    const value = round6(finite(`Room ${dim}`, v));
    if (grid === undefined) {
      if (value <= 0) throw new RangeError(`Room ${dim} must be greater than zero`);
      next[dim] = value;
    } else {
      next[dim] = Math.max(value, round6(Math.min(grid, room[dim])));
    }
  }
  const same =
    next.name === room.name &&
    next.base === room.base &&
    next.width === room.width &&
    next.depth === room.depth &&
    next.height === room.height;
  return same ? model : replaceRooms(model, { [room.id]: next });
}

// ------------------------------------------------------------ overrides

function checkFace(face: unknown): FaceKey {
  if (!isFaceKey(face)) throw new RangeError(`Unknown face: ${String(face)}`);
  return face;
}

/** Override one face's surface type (R5.4). Setting the type it already has changes nothing. */
export function setTypeOverride(
  model: Model,
  roomId: string,
  face: FaceKey,
  type: SurfaceType,
): Model {
  checkFace(face);
  if (!isSurfaceType(type)) throw new RangeError(`Invalid surface type: ${String(type)}`);
  const room = findRoom(model, roomId);
  if (Object.hasOwn(room.typeOverrides, face) && room.typeOverrides[face] === type) return model;
  const typeOverrides = { ...room.typeOverrides, [face]: type };
  return replaceRooms(model, { [room.id]: { ...room, typeOverrides } });
}

/** Remove one face's override. A face without one changes nothing. */
export function clearTypeOverride(model: Model, roomId: string, face: FaceKey): Model {
  checkFace(face);
  const room = findRoom(model, roomId);
  if (!Object.hasOwn(room.typeOverrides, face)) return model;
  const typeOverrides: Partial<Record<FaceKey, SurfaceType>> = {};
  for (const f of FACE_ORDER) {
    if (f !== face && Object.hasOwn(room.typeOverrides, f))
      typeOverrides[f] = room.typeOverrides[f];
  }
  return replaceRooms(model, { [room.id]: { ...room, typeOverrides } });
}

// ------------------------------------------------------------------ site

export interface SiteSettings {
  northAngle?: number;
  /** Fields to change; the others keep their value. `null` clears a field. */
  site?: Partial<Site>;
}

/**
 * Set the north angle and/or site fields (R6.4, §3.14). Everything is validated first
 * (a RangeError names the field and its range). Unchanged values return the same model;
 * otherwise the new model keeps the same `rooms` array, so surfaces are not recomputed.
 */
export function setSiteSettings(model: Model, settings: SiteSettings): Model {
  if (settings === null || typeof settings !== 'object') {
    throw new RangeError('Settings must be an object');
  }
  let northAngle = model.northAngle;
  if (Object.hasOwn(settings, 'northAngle') && settings.northAngle !== undefined) {
    northAngle = normalizeNorthAngle(settings.northAngle);
  }
  let site = model.site;
  if (Object.hasOwn(settings, 'site') && settings.site !== undefined) {
    const patch = settings.site;
    if (patch === null || typeof patch !== 'object') throw new RangeError('Site must be an object');
    const merged: Record<string, unknown> = { ...model.site };
    for (const key of Object.keys(patch)) {
      if (!Object.hasOwn(model.site, key)) throw new RangeError(`Unknown site field: ${key}`);
      merged[key] = (patch as Record<string, unknown>)[key];
    }
    const result = validateSite(merged);
    if (!result.ok) throw new RangeError(result.errors.join('; '));
    site = sameSite(result.site, model.site) ? model.site : result.site;
  }
  if (northAngle === model.northAngle && site === model.site) return model;
  return { ...model, northAngle, site };
}
