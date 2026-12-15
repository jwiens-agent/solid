// deriveSurfaces (PLAN §3.13, D26-D30): every surface, polygon, normal, boundary
// condition, partner, overlap and type, derived from the rooms and never stored.

import { EPS, approxEq, intervalOverlap, rectPolygon, round6 } from './geometry';
import { FACE_ORDER, faceBounds, faceNormal, isSurfaceType } from './room';
import type { FaceBounds } from './room';
import type { FaceKey, Model, Room, SurfaceType, Vec3 } from './types';

export type SurfaceId = string;
export type BoundaryCondition = 'outdoors' | 'ground' | 'surface';

export interface Partner {
  surfaceId: SurfaceId;
  roomId: string;
  face: FaceKey;
  /** In THIS surface's plane, counterclockwise from outside THIS surface (D28); 4 vertices. */
  overlap: readonly Vec3[];
  /** m², rounded to 1e-6. */
  area: number;
  /** The overlap covers this whole surface (each bound within EPS). */
  full: boolean;
}

export interface Surface {
  id: SurfaceId;
  roomId: string;
  face: FaceKey;
  vertices: readonly Vec3[];
  normal: Vec3;
  area: number;
  type: { auto: SurfaceType; effective: SurfaceType; overridden: boolean };
  boundary: BoundaryCondition;
  partners: readonly Partner[];
}

export interface SurfaceSet {
  /** model.rooms order, then FACE_ORDER. */
  all: readonly Surface[];
  get(id: SurfaceId): Surface | undefined;
  ofRoom(roomId: string): readonly Surface[];
}

export function surfaceId(roomId: string, face: FaceKey): SurfaceId {
  return `${roomId}:${face}`;
}

/** Opposite-facing face pairs (A's face, B's face) tested for every room pair (§3.13). */
const PAIRS: readonly (readonly [FaceKey, FaceKey])[] = [
  ['east', 'west'],
  ['west', 'east'],
  ['north', 'south'],
  ['south', 'north'],
  ['top', 'bottom'],
  ['bottom', 'top'],
];

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

/**
 * Build a SurfaceSet around a list of surfaces. `get` and `ofRoom` are
 * non-enumerable so two sets compare equal with a deep-equal on their data.
 * Lookups use own keys only (no inherited-key hits such as "constructor").
 */
export function makeSurfaceSet(all: readonly Surface[]): SurfaceSet {
  const byId: Record<string, Surface> = Object.create(null);
  const byRoom: Record<string, Surface[]> = Object.create(null);
  for (const s of all) {
    if (!(s.id in byId)) byId[s.id] = s;
    (byRoom[s.roomId] ??= []).push(s);
  }
  for (const key of Object.keys(byRoom)) Object.freeze(byRoom[key]);
  const set = { all: Object.freeze([...all]) } as SurfaceSet;
  Object.defineProperty(set, 'get', {
    value: (id: SurfaceId): Surface | undefined => (typeof id === 'string' ? byId[id] : undefined),
  });
  Object.defineProperty(set, 'ofRoom', {
    value: (roomId: string): readonly Surface[] =>
      typeof roomId === 'string' ? (byRoom[roomId] ?? []) : [],
  });
  return Object.freeze(set);
}

/**
 * The raw override value of a face, exactly as stored: undefined when there is
 * none. Never throws: null or non-object `typeOverrides` and inherited keys
 * count as no override. Shared by deriveSurfaces and the invariant checker.
 */
export function rawOverrideOf(room: Room, face: FaceKey): unknown {
  const overrides: unknown = room.typeOverrides;
  if (overrides === null || typeof overrides !== 'object') return undefined;
  if (!Object.hasOwn(overrides, face)) return undefined;
  return (overrides as Record<string, unknown>)[face];
}

/** The valid override of a face, or undefined (none, or an invalid value is ignored). */
export function overrideOf(room: Room, face: FaceKey): SurfaceType | undefined {
  const t = rawOverrideOf(room, face);
  return isSurfaceType(t) ? t : undefined;
}

function autoType(face: FaceKey, hasPartner: boolean): SurfaceType {
  if (face === 'bottom') return 'floor';
  if (face === 'top') return hasPartner ? 'ceiling' : 'roof';
  return hasPartner ? 'internalWall' : 'externalWall';
}

interface MutablePartner {
  roomIndex: number;
  partner: Partner;
}

/**
 * The boundary a surface has where no partner covers it (D64): Ground for a floor at or below base
 * 0, Outdoors otherwise. deriveSurfaces uses it for a surface with no partner; parts use it for
 * the exposed remainder of a partly shared surface.
 */
export function exposedBoundary(room: Pick<Room, 'base'>, face: FaceKey): BoundaryCondition {
  return face === 'bottom' && round6(room.base) <= EPS ? 'ground' : 'outdoors';
}

function overlapIsFull(
  own: FaceBounds,
  u: readonly [number, number],
  v: readonly [number, number],
) {
  return (
    approxEq(u[0], own.u[0]) &&
    approxEq(u[1], own.u[1]) &&
    approxEq(v[0], own.v[0]) &&
    approxEq(v[1], own.v[1])
  );
}

function compute(rooms: readonly Room[]): SurfaceSet {
  const n = rooms.length;
  const bounds = rooms.map((r) => {
    const b = {} as Record<FaceKey, FaceBounds>;
    for (const f of FACE_ORDER) b[f] = faceBounds(r, f);
    return b;
  });
  // partner lists per room index and face
  const found: Record<FaceKey, MutablePartner[]>[] = rooms.map(() => ({
    bottom: [],
    top: [],
    north: [],
    south: [],
    east: [],
    west: [],
  }));

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (const [fa, fb] of PAIRS) {
        const ba = bounds[i]![fa];
        const bb = bounds[j]![fb];
        if (!approxEq(ba.plane, bb.plane)) continue;
        const u = intervalOverlap(ba.u, bb.u);
        if (u === null) continue;
        const v = intervalOverlap(ba.v, bb.v);
        if (v === null) continue;
        const area = round6((u[1] - u[0]) * (v[1] - v[0]));
        const ra = rooms[i]!;
        const rb = rooms[j]!;
        found[i]![fa].push({
          roomIndex: j,
          partner: {
            surfaceId: surfaceId(rb.id, fb),
            roomId: rb.id,
            face: fb,
            overlap: rectPolygon(fa, ba.plane, u, v),
            area,
            full: overlapIsFull(ba, u, v),
          },
        });
        found[j]![fb].push({
          roomIndex: i,
          partner: {
            surfaceId: surfaceId(ra.id, fa),
            roomId: ra.id,
            face: fa,
            overlap: rectPolygon(fb, bb.plane, u, v),
            area,
            full: overlapIsFull(bb, u, v),
          },
        });
      }
    }
  }

  const all: Surface[] = [];
  for (let i = 0; i < n; i++) {
    const room = rooms[i]!;
    for (const face of FACE_ORDER) {
      const fb = bounds[i]![face];
      const partners = found[i]![face].sort(
        (a, b) =>
          a.roomIndex - b.roomIndex ||
          FACE_ORDER.indexOf(a.partner.face) - FACE_ORDER.indexOf(b.partner.face),
      ).map((p) => p.partner);
      const hasPartner = partners.length > 0;
      const auto = autoType(face, hasPartner);
      const override = overrideOf(room, face);
      const boundary: BoundaryCondition = hasPartner ? 'surface' : exposedBoundary(room, face);
      all.push({
        id: surfaceId(room.id, face),
        roomId: room.id,
        face,
        vertices: rectPolygon(face, fb.plane, fb.u, fb.v),
        normal: faceNormal(face),
        area: round6((fb.u[1] - fb.u[0]) * (fb.v[1] - fb.v[0])),
        type: { auto, effective: override ?? auto, overridden: override !== undefined },
        boundary,
        partners,
      });
    }
  }
  return makeSurfaceSet(deepFreeze(all));
}

const memo = new WeakMap<readonly Room[], SurfaceSet>();

/**
 * Derive every surface of the model. Pure, and memoized on the `model.rooms`
 * array object: edits that keep the same array (north angle, site) reuse it.
 * The result is deeply frozen; copy before changing anything.
 */
export function deriveSurfaces(model: Model): SurfaceSet {
  const rooms = model.rooms;
  const cached = memo.get(rooms);
  if (cached) return cached;
  const set = compute(rooms);
  memo.set(rooms, set);
  return set;
}
