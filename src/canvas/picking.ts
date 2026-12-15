// Picking (PLAN §3.6, R5.5): a ray through a viewport position becomes the nearest visible
// (roomId, face). Like the draw box's first-corner pick, the nearest hit along the ray decides,
// so a taller room hides the faces behind it. Picking only reads state.
import { Vector3 } from 'three';
import type { GroundPoint } from '../core/command';
import { getState } from '../core/store';
import { deriveSurfaces, type Surface } from '../model/surfaces';
import type { FaceKey, Vec3 } from '../model/types';
import { snapPoint } from './grid';
import {
  cameraRay,
  groundPointAt,
  pointerTracker,
  viewportNdc,
  type GroundSource,
} from './pointer';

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

/**
 * What picking, the draw box and the surface drag need from the viewport (D40): the one ray for
 * a position, and the snapped point under it on a horizontal plane. Unit tests run without one.
 */
export interface PickHost {
  rayAt(x: number, y: number): PickRay | null;
  /** The snapped point under a viewport position on the horizontal plane at elevation z. */
  groundAt(x: number, y: number, z: number): GroundPoint | null;
  /** The unit direction the camera looks along (T34, D59). Optional: unit-test hosts may omit it. */
  viewDirection?(): Vec3 | null;
}

let host: PickHost | null = null;

export function bindPickHost(next: PickHost | null): void {
  host = next;
}

/** True while a host is bound (a viewport is mounted). */
export function hasPickHost(): boolean {
  return host !== null;
}

/** The ray through a viewport position from the one bound host, or null without one. */
export function rayAt(x: number, y: number): PickRay | null {
  return host?.rayAt(x, y) ?? null;
}

/** The unit direction the camera looks along, or null without a viewport (T34, D59). */
export function viewDirection(): Vec3 | null {
  return host?.viewDirection?.() ?? null;
}

/** The snapped point under a viewport position on the plane at elevation z, or null. */
export function groundAt(x: number, y: number, z: number): GroundPoint | null {
  return host?.groundAt(x, y, z) ?? null;
}

/** The host for a viewport's camera, built from the same source as the ground resolver. */
export function createPickHost(src: GroundSource): PickHost {
  const ndc = (x: number, y: number) => viewportNdc(x, y, src.size());
  return {
    groundAt(x, y, z) {
      src.sync();
      const p = ndc(x, y);
      const hit = groundPointAt(src.camera, p.x, p.y, z);
      return hit ? snapPoint(hit, src.settings()) : null;
    },
    viewDirection() {
      src.sync();
      const d = src.camera.getWorldDirection(new Vector3());
      return { x: d.x, y: d.y, z: d.z };
    },
    rayAt(x, y) {
      src.sync();
      const p = ndc(x, y);
      // setFromCamera: from the camera in perspective, from the near plane and parallel to the
      // view in orthographic (D61). Starting at the camera position would be wrong there.
      const ray: PickRay = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } };
      cameraRay(src.camera, p.x, p.y, ray);
      return ray;
    },
  };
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
 * The one nearest-hit helper (D40), shared by picking and the draw box's first press. Edges are
 * inclusive. On an exact tie a face that looks toward the ray's origin wins, then a top face
 * over a wall (a ray along a roof edge gives the roof), then the earlier one in model order.
 */
export function pickSurface(surfaces: readonly Surface[], ray: PickRay): PickHit | null {
  let best: { s: Surface; t: number; front: boolean } | null = null;
  for (const s of surfaces) {
    const t = hitQuad(s, ray);
    if (t === null) continue;
    const front = dot(s.normal, ray.dir) < 0;
    let wins = !best || t < best.t - TIE;
    if (best && !wins && Math.abs(t - best.t) <= TIE) {
      wins = front !== best.front ? front : s.face === 'top' && best.s.face !== 'top';
    }
    if (wins) best = { s, t, front };
  }
  return best ? { roomId: best.s.roomId, face: best.s.face, t: best.t } : null;
}

/** Picks under a viewport position against the current model. Null without a viewport. */
export function pickAt(x: number, y: number): PickHit | null {
  const ray = rayAt(x, y);
  if (!ray) return null;
  return pickSurface(deriveSurfaces(getState().project.model).all, ray);
}

/** Picks under the last pointer position in the canvas. */
export function pickUnderCursor(): PickHit | null {
  const at = pointerTracker.position();
  return at ? pickAt(at.x, at.y) : null;
}
