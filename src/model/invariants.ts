// Surface invariants (PLAN §3.13). Returns a list of violations, [] when all hold.
// Each message starts with the surface id (or the room id) it is about.

import {
  EPS,
  approxEq,
  distance,
  newellNormal,
  polygonBounds,
  rectPolygon,
  round6,
} from './geometry';
import { FACE_ORDER, faceBounds, faceNormal, roomCenter } from './room';
import { deriveSurfaces, surfaceId } from './surfaces';
import type { Partner, Surface, SurfaceSet } from './surfaces';
import type { FaceKey, Model, Room, SurfaceType, Vec3 } from './types';

const AXES = ['x', 'y', 'z'] as const;

function sameVec(a: Vec3, b: Vec3, tol: number = EPS): boolean {
  return distance(a, b) <= tol;
}

function samePolygon(a: readonly Vec3[], b: readonly Vec3[]): boolean {
  return a.length === b.length && a.every((p, i) => sameVec(p, b[i]!));
}

/** b is a with the order reversed, starting anywhere (reverse cyclic order, within EPS). */
function isReversedCycle(a: readonly Vec3[], b: readonly Vec3[]): boolean {
  const n = a.length;
  if (b.length !== n || n === 0) return false;
  for (let k = 0; k < n; k++) {
    let ok = true;
    for (let i = 0; i < n && ok; i++) ok = sameVec(a[i]!, b[(((k - i) % n) + n) % n]!);
    if (ok) return true;
  }
  return false;
}

function autoType(face: FaceKey, hasPartner: boolean): SurfaceType {
  if (face === 'bottom') return 'floor';
  if (face === 'top') return hasPartner ? 'ceiling' : 'roof';
  return hasPartner ? 'internalWall' : 'externalWall';
}

function checkOverlapInside(s: Surface, p: Partner, out: string[]): void {
  const sb = polygonBounds(s.vertices);
  const ob = polygonBounds(p.overlap);
  for (const a of AXES) {
    if (ob.min[a] < sb.min[a] - EPS || ob.max[a] > sb.max[a] + EPS) {
      out.push(`${s.id}: overlap with ${p.surfaceId} lies outside the surface (${a})`);
      return;
    }
  }
  const spans = AXES.map((a) => ob.max[a] - ob.min[a]).sort((x, y) => y - x);
  if (!(round6(spans[0]!) > EPS) || !(round6(spans[1]!) > EPS)) {
    out.push(`${s.id}: overlap with ${p.surfaceId} is not longer than EPS on both sides`);
  }
}

function checkPartner(s: Surface, p: Partner, set: SurfaceSet, out: string[]): void {
  const other = set.get(p.surfaceId);
  if (!other || other.roomId !== p.roomId || other.face !== p.face) {
    out.push(`${s.id}: partner ${p.surfaceId} does not exist or does not match`);
    return;
  }
  const back = other.partners.find((q) => q.surfaceId === s.id);
  if (!back) {
    out.push(`${s.id}: partner ${p.surfaceId} does not list this surface back`);
    return;
  }
  if (!approxEq(back.area, p.area, 1e-6)) {
    out.push(`${s.id}: overlap area ${p.area} differs from the partner's ${back.area}`);
  }
  if (!isReversedCycle(p.overlap, back.overlap)) {
    out.push(`${s.id}: overlap with ${p.surfaceId} is not the partner's overlap reversed`);
  }
  checkOverlapInside(s, p, out);
  const pb = polygonBounds(p.overlap);
  const sb = polygonBounds(s.vertices);
  const full = AXES.every((a) => approxEq(pb.min[a], sb.min[a]) && approxEq(pb.max[a], sb.max[a]));
  if (p.full !== full) out.push(`${s.id}: full flag for ${p.surfaceId} should be ${full}`);
}

function checkSurface(room: Room, face: FaceKey, set: SurfaceSet, out: string[]): void {
  const s = set.get(surfaceId(room.id, face));
  if (!s) {
    out.push(`${surfaceId(room.id, face)}: surface is missing`);
    return;
  }
  if (s.roomId !== room.id || s.face !== face) {
    out.push(`${s.id}: roomId or face does not match the id`);
  }
  const fb = faceBounds(room, face);
  // 2. polygon, plane, normal
  if (s.vertices.length !== 4) {
    out.push(`${s.id}: polygon has ${s.vertices.length} vertices, expected 4`);
  } else {
    if (!samePolygon(s.vertices, rectPolygon(face, fb.plane, fb.u, fb.v))) {
      out.push(`${s.id}: vertices differ from the vertex-order table`);
    }
    const axis =
      face === 'east' || face === 'west' ? 'x' : face === 'north' || face === 'south' ? 'y' : 'z';
    if (!s.vertices.every((v) => approxEq(v[axis], fb.plane))) {
      out.push(`${s.id}: a vertex is off the face's plane`);
    }
    if (!sameVec(newellNormal(s.vertices), s.normal, 1e-6)) {
      out.push(`${s.id}: polygon normal (Newell) differs from the stored normal`);
    }
  }
  const nrm = s.normal;
  const unitAxis =
    approxEq(Math.hypot(nrm.x, nrm.y, nrm.z), 1, 1e-9) &&
    [nrm.x, nrm.y, nrm.z].filter((c) => c === 0).length === 2;
  if (!unitAxis) {
    out.push(`${s.id}: normal is not a unit axis vector`);
  } else {
    const center = roomCenter(room);
    const c = { x: 0, y: 0, z: 0 };
    for (const v of s.vertices) {
      c.x += v.x / s.vertices.length;
      c.y += v.y / s.vertices.length;
      c.z += v.z / s.vertices.length;
    }
    const dot = (c.x - center.x) * nrm.x + (c.y - center.y) * nrm.y + (c.z - center.z) * nrm.z;
    if (!(dot > 0)) out.push(`${s.id}: normal does not point away from the room`);
    if (!sameVec(nrm, faceNormal(face), 1e-9)) {
      out.push(`${s.id}: normal does not match the face direction`);
    }
  }
  // 3. area
  const area = round6((fb.u[1] - fb.u[0]) * (fb.v[1] - fb.v[0]));
  if (!(s.area > 0) || !approxEq(s.area, area, 1e-6)) {
    out.push(`${s.id}: area ${s.area} should be ${area}`);
  }
  // 6. boundary condition
  const hasPartner = s.partners.length > 0;
  const boundary = hasPartner
    ? 'surface'
    : face === 'bottom' && round6(room.base) <= EPS
      ? 'ground'
      : 'outdoors';
  if (s.boundary !== boundary) {
    out.push(`${s.id}: boundary is ${s.boundary}, expected ${boundary}`);
  }
  // 7. type
  const auto = autoType(face, hasPartner);
  if (s.type.auto !== auto) out.push(`${s.id}: auto type is ${s.type.auto}, expected ${auto}`);
  const ov = Object.hasOwn(room.typeOverrides, face) ? room.typeOverrides[face] : undefined;
  if (s.type.effective !== (ov ?? auto) || s.type.overridden !== (ov !== undefined)) {
    out.push(`${s.id}: effective type or overridden flag does not follow the override`);
  }
  // 4, 5, 8. partners
  for (const p of s.partners) checkPartner(s, p, set, out);
}

/**
 * Check every surface invariant of §3.13. Pass `set` to check a hand-built set
 * against the model's rooms; by default the derived set is checked.
 */
export function checkSurfaceInvariants(
  model: Model,
  set: SurfaceSet = deriveSurfaces(model),
): string[] {
  const out: string[] = [];
  const seen: Record<string, true> = Object.create(null);
  for (const room of model.rooms) {
    if (room.id in seen) out.push(`${room.id}: duplicate room id`);
    seen[room.id] = true;
  }
  for (const room of model.rooms) {
    if (set.ofRoom(room.id).length !== 6) {
      out.push(`${room.id}: expected 6 surfaces, found ${set.ofRoom(room.id).length}`);
    }
    for (const face of FACE_ORDER) checkSurface(room, face, set, out);
  }
  const expected = model.rooms.length * 6;
  if (set.all.length !== expected) {
    out.push(`set: expected ${expected} surfaces in total, found ${set.all.length}`);
  }
  return out;
}
