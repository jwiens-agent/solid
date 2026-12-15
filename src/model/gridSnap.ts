// Grid-line rules for nudges and Snap selection to grid (PLAN P2 T32, D56, D57, D58). Pure.
//
// A coordinate is "on the grid" when it is within 1e-6 m of a whole multiple of the grid size.
// Every result is rounded to 1e-6 m, so a value the app wrote is never seen as off-grid.
import { round6 } from './geometry';
import { faceBounds, faceNormal } from './room';
import { partnerSet, pushFace } from './ops';
import { deriveSurfaces, surfaceId } from './surfaces';
import type { FaceKey, Model, Room } from './types';

/** D56: how far from a grid line a value may be and still count as on it (m). */
export const ON_GRID_TOLERANCE = 1e-6;

function checkGrid(g: number): void {
  if (typeof g !== 'number' || !Number.isFinite(g) || g <= 0) {
    throw new RangeError('Grid size must be greater than zero');
  }
}

/** The grid line index nearest to `v` (ties go up, as `Math.round` does). */
function nearestIndex(v: number, g: number): number {
  return Math.round(v / g);
}

/** True when `v` is within 1e-6 m of a whole multiple of `g` (D56). */
export function isOnGrid(v: number, g: number): boolean {
  checkGrid(g);
  return round6(Math.abs(v - nearestIndex(v, g) * g)) <= ON_GRID_TOLERANCE;
}

/** The grid line nearest to `v`, rounded to 1e-6 m. */
export function nearestGridLine(v: number, g: number): number {
  checkGrid(g);
  return round6(nearestIndex(v, g) * g);
}

/**
 * The `count`-th grid line strictly beyond `v` in direction `dir` (+1 or -1), counting the first
 * line as the first (D56). From a value on the grid the first line is one full step away; from an
 * off-grid value it is the line less than one step away.
 */
export function nextGridLine(v: number, g: number, dir: 1 | -1, count = 1): number {
  checkGrid(g);
  if (dir !== 1 && dir !== -1) throw new RangeError('Direction must be 1 or -1');
  if (!Number.isInteger(count) || count < 1) throw new RangeError('Count must be a whole number');
  const n = nearestIndex(v, g);
  let first: number;
  if (round6(Math.abs(v - n * g)) <= ON_GRID_TOLERANCE) first = n + dir;
  else first = dir > 0 ? Math.ceil(v / g) : Math.floor(v / g);
  return round6((first + dir * (count - 1)) * g);
}

/** The axes a room moves along. `z` is the base elevation. */
export type RoomAxis = 'x' | 'y' | 'z';

function lowest(rooms: readonly Room[], axis: RoomAxis): number {
  if (rooms.length === 0) throw new RangeError('No rooms to move');
  let lo = Infinity;
  for (const r of rooms) lo = Math.min(lo, axis === 'x' ? r.x : axis === 'y' ? r.y : r.base);
  return lo;
}

/**
 * D57: the one delta for a room drag along `axis`. The group's lowest coordinate on that axis is
 * moved by `rawDelta` and, with `snap` on, rounded to the nearest grid line; every room gets the
 * same delta, so the layout and the shared walls survive. With `snap` off it is `rawDelta`.
 */
export function snapGroupDelta(
  rooms: readonly Room[],
  axis: RoomAxis,
  rawDelta: number,
  g: number,
  snap: boolean,
): number {
  if (!Number.isFinite(rawDelta)) throw new RangeError('Delta must be a finite number');
  if (!snap) return rawDelta;
  checkGrid(g);
  const lo = lowest(rooms, axis);
  return round6(nearestGridLine(lo + rawDelta, g) - round6(lo));
}

/**
 * D56/D57: the delta for a room nudge along `axis`: the group's lowest coordinate goes to the
 * `count`-th grid line strictly beyond it in direction `dir`. Every room gets the same delta.
 */
export function nudgeGroupDelta(
  rooms: readonly Room[],
  axis: RoomAxis,
  dir: 1 | -1,
  count: number,
  g: number,
): number {
  const lo = round6(lowest(rooms, axis));
  return round6(nextGridLine(lo, g, dir, count) - lo);
}

// ------------------------------------------------------- Snap selection to grid

/** Sign of the face's outward normal along its axis. */
function normalSign(face: FaceKey): 1 | -1 {
  const n = faceNormal(face);
  return n.x + n.y + n.z > 0 ? 1 : -1;
}

export interface SnapResult {
  model: Model;
  /** Names of rooms that stopped a face short of its line (R5.9 clamp), once each. */
  blockedBy: string[];
}

function roomOf(model: Model, id: string): Room | undefined {
  return model.rooms.find((r) => r.id === id);
}

/**
 * Push one face so its plane lands on `target`, through `pushFace` (so its partner set moves with
 * it, R5.8, and the R5.9 clamp holds). Reports the rooms that clamped it.
 */
function pushFaceTo(
  model: Model,
  roomId: string,
  face: FaceKey,
  target: number,
  g: number,
  blocked: Set<string>,
): Model {
  const room = roomOf(model, roomId);
  if (!room) return model;
  const plane = faceBounds(room, face).plane;
  const distance = round6((target - plane) * normalSign(face));
  if (distance === 0) return model;
  const members = partnerSet(deriveSurfaces(model), roomId, face);
  const next = pushFace(model, roomId, face, distance, g);
  const landed = roomOf(next, roomId);
  if (landed && faceBounds(landed, face).plane === target) return next;
  // Clamped: name the rooms of the set that sit at their minimum size on a moved axis.
  const names: string[] = [];
  for (const m of members) {
    const before = roomOf(model, m.roomId);
    const after = roomOf(next, m.roomId);
    if (!before || !after) continue;
    const dim =
      m.face === 'east' || m.face === 'west'
        ? 'width'
        : m.face === 'north' || m.face === 'south'
          ? 'depth'
          : 'height';
    // The clamp stops a dimension at one grid step (or at its current size when thinner).
    if (after[dim] <= g + ON_GRID_TOLERANCE) names.push(after.name);
  }
  if (names.length === 0 && next === model && members[0]) {
    const r = roomOf(model, members[0].roomId);
    if (r) names.push(r.name);
  }
  for (const n of names) blocked.add(n);
  return next;
}

const AXES: readonly (readonly [FaceKey, FaceKey])[] = [
  ['west', 'east'],
  ['south', 'north'],
  ['bottom', 'top'],
];

interface RoomMove {
  roomId: string;
  face: FaceKey;
  target: number;
  /** The original partner set (R5.8); used to name blockers. */
  members: { roomId: string; face: FaceKey }[];
}

/**
 * The rooms whose clamp stopped a move: members of its original partner set that the move would
 * shrink and that already sit at their minimum size on the moved axis. `dir` is +1 or -1, the
 * way the plane still has to go.
 */
function blockersOf(model: Model, mv: RoomMove, dir: 1 | -1, g: number): string[] {
  const names: string[] = [];
  for (const m of mv.members) {
    const r = roomOf(model, m.roomId);
    if (!r || normalSign(m.face) * dir > 0) continue; // this face grows: it cannot be the clamp
    const dim =
      m.face === 'east' || m.face === 'west'
        ? 'width'
        : m.face === 'north' || m.face === 'south'
          ? 'depth'
          : 'height';
    if (r[dim] <= g + ON_GRID_TOLERANCE) names.push(r.name);
  }
  if (names.length === 0 && mv.members[0]) {
    const r = roomOf(model, mv.members[0].roomId);
    if (r) names.push(r.name);
  }
  return names;
}

/**
 * D58, rooms: every face of every room goes to its nearest grid line through `pushFace`. If a room's
 * two faces on one axis would land on the same line, the upper one goes one grid step above the
 * lower.
 *
 * The result does not depend on the order of `roomIds` (AC3, Q25): all targets and partner sets
 * come from the ORIGINAL model. The moves then run per axis, planes moving up from the highest
 * down and planes moving down from the lowest up, so a selected neighbour is never in the way;
 * a few more passes settle anything left. Only a room whose clamp leaves a face off its target is
 * named in `blockedBy`, judged on the final model.
 */
export function snapRoomsToGrid(model: Model, roomIds: readonly string[], g: number): SnapResult {
  checkGrid(g);
  const original = deriveSurfaces(model);
  const moves: RoomMove[] = [];
  for (const id of new Set(roomIds)) {
    const room = roomOf(model, id);
    if (!room) continue;
    for (const [lowFace, highFace] of AXES) {
      const lo = nearestGridLine(faceBounds(room, lowFace).plane, g);
      let hi = nearestGridLine(faceBounds(room, highFace).plane, g);
      if (hi <= lo) hi = round6(lo + g);
      for (const [face, target] of [
        [lowFace, lo],
        [highFace, hi],
      ] as const) {
        const members = partnerSet(original, id, face).map((x) => ({
          roomId: x.roomId,
          face: x.face,
        }));
        // One move per selected face. A shared wall usually moves with its partner on the first
        // push; if a move on another axis has since ended the overlap, this face still gets its own.
        moves.push({ roomId: id, face, target, members });
      }
    }
  }

  let m = model;
  const planeOf = (mv: RoomMove): number | undefined => {
    const r = roomOf(m, mv.roomId);
    return r ? faceBounds(r, mv.face).plane : undefined;
  };
  const axisOf = (f: FaceKey) => AXES.findIndex((a) => a.includes(f));
  for (let pass = 0; pass < moves.length + 4; pass++) {
    let changed = false;
    for (let axis = 0; axis < AXES.length; axis++) {
      const here: { mv: RoomMove; plane: number }[] = [];
      for (const mv of moves) {
        const plane = planeOf(mv);
        if (axisOf(mv.face) === axis && plane !== undefined) here.push({ mv, plane });
      }
      const up = here.filter((x) => x.mv.target > x.plane).sort((a, b) => b.plane - a.plane);
      const down = here.filter((x) => x.mv.target < x.plane).sort((a, b) => a.plane - b.plane);
      for (const { mv } of [...up, ...down]) {
        const plane = planeOf(mv);
        if (plane === undefined) continue;
        const distance = round6((mv.target - plane) * normalSign(mv.face));
        if (distance === 0) continue;
        const next = pushFace(m, mv.roomId, mv.face, distance, g);
        if (next !== m) changed = true;
        m = next;
      }
    }
    if (!changed) break;
  }

  const blocked = new Set<string>();
  for (const mv of moves) {
    const plane = planeOf(mv);
    if (plane === undefined || plane === mv.target) continue;
    for (const n of blockersOf(m, mv, mv.target > plane ? 1 : -1, g)) blocked.add(n);
  }
  return { model: m, blockedBy: [...blocked] };
}

/**
 * D58, surfaces: each surface goes to its nearest grid line through `pushFace`. A partner set moves
 * once; a surface whose set already moved is skipped (its plane is on the line already).
 */
export function snapSurfacesToGrid(
  model: Model,
  surfaces: readonly { roomId: string; face: FaceKey }[],
  g: number,
): SnapResult {
  checkGrid(g);
  const blocked = new Set<string>();
  let m = model;
  const done = new Set<string>();
  for (const s of surfaces) {
    const set = deriveSurfaces(m);
    if (!set.get(surfaceId(s.roomId, s.face))) continue;
    const closure = partnerSet(set, s.roomId, s.face).map((x) => surfaceId(x.roomId, x.face));
    if (closure.some((id) => done.has(id))) continue;
    for (const id of closure) done.add(id);
    const room = roomOf(m, s.roomId);
    if (!room) continue;
    const target = nearestGridLine(faceBounds(room, s.face).plane, g);
    m = pushFaceTo(m, s.roomId, s.face, target, g, blocked);
  }
  return { model: m, blockedBy: [...blocked] };
}
