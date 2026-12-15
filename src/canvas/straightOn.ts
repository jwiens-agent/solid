// Straight-on views (PLAN P2 T34, D59). A view is straight-on when the angle between the view
// direction and the nearest world axis is at most 1 degree. The axis it looks along is the one
// the room drag leaves alone: looking along z (top, bottom) moves in x/y, along y (front, back)
// in x/z, along x (left, right) in y/z. The camera's roll does not enter: only the direction does.
import type { Vec3 } from '../model/types';
import { registerProbe } from '../testing/probes';
import { viewDirection } from './picking';

export type ViewAxis = 'x' | 'y' | 'z';

/** D59: how far from an axis a view may be and still count as straight-on. */
export const STRAIGHT_ON_TOLERANCE_DEG = 1;

/** The axis the view looks along, or null when it is not within 1 degree of one. */
export function straightOnAxis(direction: Vec3): ViewAxis | null {
  const { x, y, z } = direction;
  if (![x, y, z].every(Number.isFinite)) return null;
  const len = Math.hypot(x, y, z);
  if (!(len > 0)) return null;
  const abs = { x: Math.abs(x), y: Math.abs(y), z: Math.abs(z) };
  const axis: ViewAxis = abs.x >= abs.y && abs.x >= abs.z ? 'x' : abs.y >= abs.z ? 'y' : 'z';
  const angle = (Math.acos(Math.min(1, abs[axis] / len)) * 180) / Math.PI;
  return angle <= STRAIGHT_ON_TOLERANCE_DEG + 1e-9 ? axis : null;
}

/** The axis of the view now, or null (oblique, or no viewport). */
export function currentStraightOnAxis(): ViewAxis | null {
  const d = viewDirection();
  return d ? straightOnAxis(d) : null;
}

registerProbe('straightOn', () => currentStraightOnAxis());
