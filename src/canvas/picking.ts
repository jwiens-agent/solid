// Picking (PLAN §3.6, R5.5): a ray through a viewport position becomes the nearest visible
// (roomId, face). Like the draw box's first-corner pick, the nearest hit along the ray decides,
// so a taller room hides the faces behind it. Picking only reads state.
import { getState } from '../core/store';
import { deriveSurfaces, type Surface } from '../model/surfaces';
import type { FaceKey, Vec3 } from '../model/types';
import { pointerTracker } from './pointer';

export interface PickRay {
  origin: Vec3;
  dir: Vec3;
}

export interface PickHit {
  roomId: string;
  face: FaceKey;
  /** Distance along the ray, in units of `dir`'s length. */
  t: number;
}

/** What picking needs from the viewport: a ray for a position. Unit tests run without one. */
export interface PickHost {
  rayAt(x: number, y: number): PickRay | null;
}

let host: PickHost | null = null;

export function bindPickHost(next: PickHost | null): void {
  host = next;
}

/** Hits closer than this along the ray are the same distance (a wall two rooms share). */
const TIE = 1e-9;

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

/** Distance along the ray to a planar rectangle (inclusive edges), or null. */
function hitQuad(s: Surface, ray: PickRay): number | null {
  const [v0, v1, , v3] = s.vertices;
  if (!v0 || !v1 || !v3) return null;
  const denom = dot(s.normal, ray.dir);
  if (Math.abs(denom) < 1e-12) return null;
  const t = dot(s.normal, sub(v0, ray.origin)) / denom;
  if (!(t > 0) || !Number.isFinite(t)) return null;
  const p = {
    x: ray.origin.x + ray.dir.x * t,
    y: ray.origin.y + ray.dir.y * t,
    z: ray.origin.z + ray.dir.z * t,
  };
  const e1 = sub(v1, v0);
  const e2 = sub(v3, v0);
  const d = sub(p, v0);
  const u = dot(d, e1) / dot(e1, e1);
  const w = dot(d, e2) / dot(e2, e2);
  const slack = 1e-9;
  if (u < -slack || u > 1 + slack || w < -slack || w > 1 + slack) return null;
  return t;
}

/**
 * The nearest face a ray hits. On a tie (two rooms share a wall) the face that looks toward
 * the ray's origin wins, then the earlier one in model order.
 */
export function pickSurface(surfaces: readonly Surface[], ray: PickRay): PickHit | null {
  let best: { s: Surface; t: number; front: boolean } | null = null;
  for (const s of surfaces) {
    const t = hitQuad(s, ray);
    if (t === null) continue;
    const front = dot(s.normal, ray.dir) < 0;
    if (!best || t < best.t - TIE || (Math.abs(t - best.t) <= TIE && front && !best.front)) {
      best = { s, t, front };
    }
  }
  return best ? { roomId: best.s.roomId, face: best.s.face, t: best.t } : null;
}

/** Picks under a viewport position against the current model. Null without a viewport. */
export function pickAt(x: number, y: number): PickHit | null {
  const ray = host?.rayAt(x, y);
  if (!ray) return null;
  return pickSurface(deriveSurfaces(getState().project.model).all, ray);
}

/** Picks under the last pointer position in the canvas. */
export function pickUnderCursor(): PickHit | null {
  const at = pointerTracker.position();
  return at ? pickAt(at.x, at.y) : null;
}
