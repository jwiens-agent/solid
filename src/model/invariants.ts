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
import { FACE_ORDER, faceBounds, faceNormal, isSurfaceType, roomCenter } from './room';
import { deriveSurfaces, rawOverrideOf, surfaceId } from './surfaces';
import type { Partner, Surface, SurfaceSet } from './surfaces';
import type { FaceKey, Model, Room, SurfaceType, Vec3 } from './types';

const AXES = ['x', 'y', 'z'] as const;

function show(value: unknown): string {
  try {
    return typeof value === 'string' ? JSON.stringify(value) : String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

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

/** Opposite faces, written out here on purpose: independent of surfaces.ts. */
const OPPOSITE: Record<FaceKey, FaceKey> = {
  east: 'west',
  west: 'east',
  north: 'south',
  south: 'north',
  top: 'bottom',
  bottom: 'top',
};

/** Overlap of two ranges as [lo, hi], or null when not longer than EPS. */
function overlapRange(
  a: readonly [number, number],
  b: readonly [number, number],
): [number, number] | null {
  const lo = Math.max(a[0], b[0]);
  const hi = Math.min(a[1], b[1]);
  return round6(hi - lo) > EPS ? [lo, hi] : null;
}

/** The true intersection of two faces, or null when not coplanar or not overlapping. */
function trueIntersection(
  ra: Room,
  fa: FaceKey,
  rb: Room,
  fb: FaceKey,
): { u: [number, number]; v: [number, number]; plane: number; area: number } | null {
  const a = faceBounds(ra, fa);
  const b = faceBounds(rb, fb);
  if (!approxEq(a.plane, b.plane)) return null;
  const u = overlapRange(a.u, b.u);
  const v = overlapRange(a.v, b.v);
  if (!u || !v) return null;
  return { u, v, plane: a.plane, area: round6((u[1] - u[0]) * (v[1] - v[0])) };
}

/**
 * Partners against the geometry (independent of surfaces.ts): a brute-force
 * O(rooms²) scan. Every true opposite, coplanar, overlapping face pair must be
 * listed on both surfaces with the exact overlap and area; every listed partner
 * must be such a pair.
 */
function checkPartnersAgainstGeometry(model: Model, set: SurfaceSet, out: string[]): void {
  const rooms = model.rooms;
  const byId = new Map<string, Room>();
  for (const r of rooms) if (!byId.has(r.id)) byId.set(r.id, r);
  for (let i = 0; i < rooms.length; i++) {
    const ra = rooms[i]!;
    for (const fa of FACE_ORDER) {
      const s = set.get(surfaceId(ra.id, fa));
      if (!s) continue; // reported as missing elsewhere
      const listed = new Map<string, Partner>();
      for (const p of s.partners) listed.set(p.surfaceId, p);
      const fb = OPPOSITE[fa];
      for (let j = 0; j < rooms.length; j++) {
        if (j === i) continue;
        const rb = rooms[j]!;
        const hit = trueIntersection(ra, fa, rb, fb);
        if (!hit) continue;
        const pid = surfaceId(rb.id, fb);
        const p = listed.get(pid);
        if (!p) {
          out.push(`${s.id}: missing partner ${pid}`);
          continue;
        }
        if (!samePolygon(p.overlap, rectPolygon(fa, hit.plane, hit.u, hit.v))) {
          out.push(`${s.id}: overlap with ${pid} is not the true intersection`);
        }
        if (!approxEq(p.area, hit.area, 1e-6)) {
          out.push(`${s.id}: overlap area with ${pid} is ${p.area}, true area is ${hit.area}`);
        }
      }
      const seenIds = new Set<string>();
      for (const p of s.partners) {
        if (seenIds.has(p.surfaceId)) {
          out.push(`${s.id}: partner ${p.surfaceId} is listed twice`);
          continue;
        }
        seenIds.add(p.surfaceId);
        const rb = byId.get(p.roomId);
        if (!rb || p.surfaceId !== surfaceId(p.roomId, p.face)) continue; // reported by checkPartner
        if (rb === ra) {
          out.push(`${s.id}: partner ${p.surfaceId} is on the same room`);
        } else if (p.face !== fb) {
          out.push(`${s.id}: partner ${p.surfaceId} is not the opposite face`);
        } else if (!trueIntersection(ra, fa, rb, p.face)) {
          out.push(`${s.id}: partner ${p.surfaceId} is not coplanar with a true overlap`);
        }
      }
    }
  }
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
  const raw = rawOverrideOf(room, face);
  let ov: SurfaceType | undefined;
  if (isSurfaceType(raw)) {
    ov = raw;
  } else if (raw !== undefined) {
    out.push(`${s.id}: invalid type override ${show(raw)}`);
  }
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
  checkPartnersAgainstGeometry(model, set, out);
  const expected = model.rooms.length * 6;
  if (set.all.length !== expected) {
    out.push(`set: expected ${expected} surfaces in total, found ${set.all.length}`);
  }
  return out;
}
