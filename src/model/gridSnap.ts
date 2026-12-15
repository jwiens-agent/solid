// Grid-line rules for nudges and Snap selection to grid (PLAN P2 T32, D56, D57, D58). Pure.
//
// A coordinate is "on the grid" when it is within 1e-6 m of a whole multiple of the grid size.
// Every result is rounded to 1e-6 m, so a value the app wrote is never seen as off-grid.
import { round6 } from './geometry';
import { faceBounds, faceNormal } from './room';
import { partnerSet, pushMembers } from './ops';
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

const AXES: readonly (readonly [FaceKey, FaceKey])[] = [
  ['west', 'east'],
  ['south', 'north'],
  ['bottom', 'top'],
];

interface SetMove {
  /** The original partner set (R5.8): the only faces this move touches. */
  members: { roomId: string; face: FaceKey }[];
  /** One input member, used to read the set's current plane. */
  rep: { roomId: string; face: FaceKey };
  target: number;
  axis: number;
}

const DIM_OF: Record<FaceKey, 'width' | 'depth' | 'height'> = {
  east: 'width',
  west: 'width',
  north: 'depth',
  south: 'depth',
  top: 'height',
  bottom: 'height',
};

/**
 * The planner shared by room Snap and surface Snap (D58). `faces` are the input faces: all six
 * faces of each selected room, or exactly the selected surfaces. All targets and partner sets come
 * from the ORIGINAL model, one target per shared plane (every member of a set gets the same line)
 * and one move per set, however many input faces it holds. Where both faces of one room on an axis
 * are input and would land on the same line, the upper plane goes one grid step above the lower.
 * The result does not depend on the order of `faces` (AC3, Q25). Each set moves as a whole through
 * `pushMembers`, planes moving up from the highest down and planes moving down from the lowest up;
 * a few more passes settle what a clamp left. `selectedOnAxis` holds `roomId:axisIndex` for rooms
 * that count as selected on an axis; only other rooms can be named in `blockedBy`.
 */
function planSnap(
  model: Model,
  faces: readonly { roomId: string; face: FaceKey }[],
  selectedOnAxis: ReadonlySet<string>,
  g: number,
): SnapResult {
  const original = deriveSurfaces(model);

  // Original sets that contain an input face, keyed by their sorted member ids.
  const keyOf = (members: { roomId: string; face: FaceKey }[]): string =>
    members
      .map((x) => surfaceId(x.roomId, x.face))
      .sort()
      .join('|');
  const sets = new Map<string, SetMove>();
  const setOfFace = new Map<string, string>();
  const seenRooms = new Set<string>();
  for (const { roomId: id, face } of faces) {
    const room = roomOf(model, id);
    if (!room || !original.get(surfaceId(id, face))) continue;
    seenRooms.add(id);
    const members = partnerSet(original, id, face).map((x) => ({
      roomId: x.roomId,
      face: x.face,
    }));
    const key = keyOf(members);
    setOfFace.set(surfaceId(id, face), key);
    if (!sets.has(key)) {
      // F1: the reference plane is the set's lowest member plane (ties: smallest room id, then
      // face), so the line and the displacement do not depend on which member was selected.
      let rep = members[0]!;
      let repPlane = Infinity;
      for (const x of members) {
        const r = roomOf(model, x.roomId);
        if (!r) continue;
        const plane = faceBounds(r, x.face).plane;
        const better =
          plane < repPlane ||
          (plane === repPlane &&
            (x.roomId < rep.roomId || (x.roomId === rep.roomId && x.face < rep.face)));
        if (better) {
          rep = x;
          repPlane = plane;
        }
      }
      sets.set(key, {
        members,
        rep: { roomId: rep.roomId, face: rep.face },
        target: nearestGridLine(repPlane, g),
        axis: AXES.findIndex((a) => a.includes(face)),
      });
    }
  }
  // Thin-room rule at resolution: where both faces of a room on one axis are input, its upper
  // plane is at least one step above its lower one. Targets only ever go up here, so this settles.
  for (let i = 0; i <= sets.size + 1; i++) {
    let changed = false;
    for (const id of seenRooms) {
      for (const [lowFace, highFace] of AXES) {
        const lo = sets.get(setOfFace.get(surfaceId(id, lowFace)) ?? '');
        const hi = sets.get(setOfFace.get(surfaceId(id, highFace)) ?? '');
        if (!lo || !hi || lo === hi) continue;
        if (hi.target <= lo.target) {
          hi.target = round6(lo.target + g);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  const moves = [...sets.values()];
  let m = model;
  const planeOf = (mv: SetMove): number | undefined => {
    const r = roomOf(m, mv.rep.roomId);
    return r ? faceBounds(r, mv.rep.face).plane : undefined;
  };
  for (let pass = 0; pass < moves.length + 4; pass++) {
    let changed = false;
    for (let axis = 0; axis < AXES.length; axis++) {
      const here: { mv: SetMove; plane: number }[] = [];
      for (const mv of moves) {
        const plane = planeOf(mv);
        if (mv.axis === axis && plane !== undefined) here.push({ mv, plane });
      }
      const up = here.filter((x) => x.mv.target > x.plane).sort((a, b) => b.plane - a.plane);
      const down = here.filter((x) => x.mv.target < x.plane).sort((a, b) => a.plane - b.plane);
      for (const { mv } of [...up, ...down]) {
        const plane = planeOf(mv);
        if (plane === undefined) continue;
        const worldDelta = round6(mv.target - plane);
        if (worldDelta === 0) continue;
        const next = pushMembers(m, mv.members, worldDelta, g);
        if (next !== m) changed = true;
        m = next;
      }
    }
    if (!changed) break;
  }

  // Notice (Q25): only for a set whose plane ended off its target. A member's room is named only
  // when its face would shrink it on the remaining move, it is at minimum size on that axis, and
  // it is not selected on that axis.
  const blocked = new Set<string>();
  for (const mv of moves) {
    const plane = planeOf(mv);
    if (plane === undefined || plane === mv.target) continue;
    const dir = mv.target > plane ? 1 : -1;
    for (const x of mv.members) {
      if (normalSign(x.face) * dir > 0) continue;
      if (selectedOnAxis.has(`${x.roomId}:${mv.axis}`)) continue;
      const r = roomOf(m, x.roomId);
      if (r && r[DIM_OF[x.face]] <= g + ON_GRID_TOLERANCE) blocked.add(r.name);
    }
  }
  return { model: m, blockedBy: [...blocked] };
}

/**
 * D58, rooms: every face of every selected room goes to its nearest grid line (see `planSnap`).
 * A selected room counts as selected on all three axes.
 */
export function snapRoomsToGrid(model: Model, roomIds: readonly string[], g: number): SnapResult {
  checkGrid(g);
  const faces: { roomId: string; face: FaceKey }[] = [];
  const selectedOnAxis = new Set<string>();
  for (const id of new Set(roomIds)) {
    if (!roomOf(model, id)) continue;
    for (let axis = 0; axis < AXES.length; axis++) {
      selectedOnAxis.add(`${id}:${axis}`);
      for (const face of AXES[axis]!) faces.push({ roomId: id, face });
    }
  }
  return planSnap(model, faces, selectedOnAxis, g);
}

/**
 * D58, surfaces: exactly the selected surfaces go to their nearest grid line (see `planSnap`). A
 * room counts as selected on an axis when it owns a selected surface on that axis.
 */
export function snapSurfacesToGrid(
  model: Model,
  surfaces: readonly { roomId: string; face: FaceKey }[],
  g: number,
): SnapResult {
  checkGrid(g);
  const selectedOnAxis = new Set<string>();
  for (const s of surfaces) {
    selectedOnAxis.add(`${s.roomId}:${AXES.findIndex((a) => a.includes(s.face))}`);
  }
  return planSnap(model, surfaces, selectedOnAxis, g);
}
