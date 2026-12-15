// Generic surface names (PLAN D55, P2-R5). A name is a word plus a number per room. It is computed
// from the face key and the effective type only, never stored and never from geometry, so moving,
// resizing, retyping or undoing a room cannot change a number.
import type { FaceKey, SurfaceType } from './types';

/**
 * The number among the room's surfaces of the same role, in stored order. Phase 1 box rooms have one
 * floor and one top; walls run counter-clockwise seen from above, starting at the −y wall (the one
 * the Front view looks at): south 1, east 2, north 3, west 4.
 */
const ORDINAL: Readonly<Record<FaceKey, number>> = {
  bottom: 1,
  top: 1,
  south: 1,
  east: 2,
  north: 3,
  west: 4,
};

/** The position of `face` among the room's surfaces of its own role (Floor, Wall, Roof/Ceiling). */
export function surfaceOrdinal(_room: unknown, face: FaceKey): number {
  return ORDINAL[face];
}

/** "Floor 1", "Wall 3", "Roof 1" or "Ceiling 1". The top's word follows its effective type. */
export function surfaceName(room: unknown, face: FaceKey, effectiveType: SurfaceType): string {
  const n = surfaceOrdinal(room, face);
  if (face === 'bottom') return `Floor ${n}`;
  if (face === 'top') return `${effectiveType === 'ceiling' ? 'Ceiling' : 'Roof'} ${n}`;
  return `Wall ${n}`;
}
