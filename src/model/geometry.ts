// Geometry helpers (PLAN §3.5, §3.13). Pure functions on plain data.

import type { FaceKey, Vec3 } from './types';

/** 0.5 mm: tolerance for coplanarity and overlap (PLAN §3.5). */
export const EPS = 0.0005;

/** Round to 1e-6 m (K6). Never returns -0. Non-finite values pass through. */
export function round6(n: number): number {
  const r = Math.round(n * 1e6) / 1e6;
  return r === 0 ? 0 : r;
}

/** |a - b| <= tol, after rounding the difference to 1e-6 so float noise cannot flip the answer. */
export function approxEq(a: number, b: number, tol: number = EPS): boolean {
  return round6(Math.abs(a - b)) <= tol;
}

/** True when a length is longer than EPS (compared after rounding to 1e-6). */
export function exceedsEps(length: number): boolean {
  return round6(length) > EPS;
}

/**
 * Overlap of two intervals [a0, a1] and [b0, b1]. Returns the shared interval,
 * or null when it is not longer than EPS (touching or apart).
 */
export function intervalOverlap(
  a: readonly [number, number],
  b: readonly [number, number],
): [number, number] | null {
  const lo = Math.max(a[0], b[0]);
  const hi = Math.min(a[1], b[1]);
  return exceedsEps(hi - lo) ? [lo, hi] : null;
}

/**
 * The one vertex-order helper (D28, §3.13 table): four vertices, counterclockwise
 * seen from outside the room. `plane` is the face's plane coordinate; `u` and `v`
 * are the in-plane ranges: (y, z) for east/west, (x, z) for north/south and
 * (x, y) for top/bottom. Values are rounded to 1e-6.
 */
export function rectPolygon(
  face: FaceKey,
  plane: number,
  u: readonly [number, number],
  v: readonly [number, number],
): Vec3[] {
  const p = round6(plane);
  const u0 = round6(u[0]);
  const u1 = round6(u[1]);
  const v0 = round6(v[0]);
  const v1 = round6(v[1]);
  switch (face) {
    case 'south':
      return [
        { x: u0, y: p, z: v1 },
        { x: u0, y: p, z: v0 },
        { x: u1, y: p, z: v0 },
        { x: u1, y: p, z: v1 },
      ];
    case 'east':
      return [
        { x: p, y: u0, z: v1 },
        { x: p, y: u0, z: v0 },
        { x: p, y: u1, z: v0 },
        { x: p, y: u1, z: v1 },
      ];
    case 'north':
      return [
        { x: u1, y: p, z: v1 },
        { x: u1, y: p, z: v0 },
        { x: u0, y: p, z: v0 },
        { x: u0, y: p, z: v1 },
      ];
    case 'west':
      return [
        { x: p, y: u1, z: v1 },
        { x: p, y: u1, z: v0 },
        { x: p, y: u0, z: v0 },
        { x: p, y: u0, z: v1 },
      ];
    case 'top':
      return [
        { x: u0, y: v1, z: p },
        { x: u0, y: v0, z: p },
        { x: u1, y: v0, z: p },
        { x: u1, y: v1, z: p },
      ];
    case 'bottom':
      return [
        { x: u0, y: v1, z: p },
        { x: u1, y: v1, z: p },
        { x: u1, y: v0, z: p },
        { x: u0, y: v0, z: p },
      ];
    default:
      throw new RangeError(`Unknown face: ${String(face)}`);
  }
}

/** Unit normal of a polygon by Newell's method (right-hand rule on the vertex order). */
export function newellNormal(vertices: readonly Vec3[]): Vec3 {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i]!;
    const b = vertices[(i + 1) % vertices.length]!;
    nx += (a.y - b.y) * (a.z + b.z);
    ny += (a.z - b.z) * (a.x + b.x);
    nz += (a.x - b.x) * (a.y + b.y);
  }
  const len = Math.hypot(nx, ny, nz);
  if (len === 0) return { x: 0, y: 0, z: 0 };
  return { x: nx / len, y: ny / len, z: nz / len };
}

export interface Bounds3 {
  min: Vec3;
  max: Vec3;
}

/** Axis-aligned bounds of a vertex list. */
export function polygonBounds(vertices: readonly Vec3[]): Bounds3 {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const p of vertices) {
    min.x = Math.min(min.x, p.x);
    min.y = Math.min(min.y, p.y);
    min.z = Math.min(min.z, p.z);
    max.x = Math.max(max.x, p.x);
    max.y = Math.max(max.y, p.y);
    max.z = Math.max(max.z, p.z);
  }
  return { min, max };
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}
