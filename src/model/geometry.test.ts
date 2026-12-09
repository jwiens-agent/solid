import { describe, expect, it } from 'vitest';
import {
  EPS,
  approxEq,
  exceedsEps,
  intervalOverlap,
  newellNormal,
  polygonBounds,
  rectPolygon,
  round6,
} from './geometry';
import {
  FACE_ORDER,
  createRoom,
  faceBounds,
  faceNormal,
  isFaceKey,
  modelBounds,
  oppositeFace,
  roomBounds,
} from './room';
import { deriveSurfaces } from './surfaces';
import { modelOf } from './testFixtures';
import type { FaceKey, Vec3 } from './types';

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

describe('round6 / approxEq / intervalOverlap', () => {
  it('rounds to 1e-6 and never returns -0', () => {
    expect(round6(1.0000004)).toBe(1);
    expect(round6(0.3048 * 3)).toBe(0.9144);
    expect(Object.is(round6(-0.0000001), 0)).toBe(true);
    expect(Number.isNaN(round6(NaN))).toBe(true);
  });
  it('compares with EPS after rounding', () => {
    expect(EPS).toBe(0.0005);
    expect(approxEq(1, 1.0005)).toBe(true);
    expect(approxEq(1, 1.00051)).toBe(false);
    expect(exceedsEps(0.0005)).toBe(false);
    expect(exceedsEps(0.1 + 0.2 - 0.3 + 0.0005)).toBe(false);
    expect(exceedsEps(0.000501)).toBe(true);
  });
  it('overlap needs more than EPS', () => {
    expect(intervalOverlap([0, 4], [4, 8])).toBeNull();
    expect(intervalOverlap([0, 4], [3.9996, 8])).toBeNull();
    expect(intervalOverlap([0, 4], [3, 8])).toEqual([3, 4]);
    expect(intervalOverlap([0, 4], [10, 12])).toBeNull();
  });
});

describe('rectPolygon (D28, §3.13 vertex table)', () => {
  // room x 1..4, y 2..7, z 0.5..3.5: width 3, depth 5, height 3, non-zero origin
  const room = createRoom({
    id: 'R',
    name: 'R',
    x: 1,
    y: 2,
    width: 3,
    depth: 5,
    base: 0.5,
    height: 3,
  });
  const table: Record<FaceKey, Vec3[]> = {
    south: [v(1, 2, 3.5), v(1, 2, 0.5), v(4, 2, 0.5), v(4, 2, 3.5)],
    east: [v(4, 2, 3.5), v(4, 2, 0.5), v(4, 7, 0.5), v(4, 7, 3.5)],
    north: [v(4, 7, 3.5), v(4, 7, 0.5), v(1, 7, 0.5), v(1, 7, 3.5)],
    west: [v(1, 7, 3.5), v(1, 7, 0.5), v(1, 2, 0.5), v(1, 2, 3.5)],
    top: [v(1, 7, 3.5), v(1, 2, 3.5), v(4, 2, 3.5), v(4, 7, 3.5)],
    bottom: [v(1, 7, 0.5), v(4, 7, 0.5), v(4, 2, 0.5), v(1, 2, 0.5)],
  };
  for (const face of FACE_ORDER) {
    it(`${face}: vertices match the table and the Newell normal points outward`, () => {
      const fb = faceBounds(room, face);
      const poly = rectPolygon(face, fb.plane, fb.u, fb.v);
      expect(poly).toEqual(table[face]);
      expect(newellNormal(poly)).toEqual(faceNormal(face));
      const c = { x: 2.5, y: 4.5, z: 2 };
      const mid = polygonBounds(poly);
      const centre = {
        x: (mid.min.x + mid.max.x) / 2,
        y: (mid.min.y + mid.max.y) / 2,
        z: (mid.min.z + mid.max.z) / 2,
      };
      const n = faceNormal(face);
      const dot = (centre.x - c.x) * n.x + (centre.y - c.y) * n.y + (centre.z - c.z) * n.z;
      expect(dot).toBeGreaterThan(0);
    });
  }
  it('derived surfaces use the same table for a room with unequal sides', () => {
    const set = deriveSurfaces(modelOf(room));
    for (const face of FACE_ORDER) {
      const s = set.get(`R:${face}`)!;
      expect(s.vertices).toEqual(table[face]);
      expect(s.normal).toEqual(faceNormal(face));
    }
  });
  it('rounds to 1e-6 and rejects an unknown face', () => {
    const p = rectPolygon('east', 1.0000004, [0, 1], [0, 1]);
    expect(p[0]!.x).toBe(1);
    expect(() => rectPolygon('constructor' as FaceKey, 0, [0, 1], [0, 1])).toThrow(RangeError);
  });
  it('newellNormal of a degenerate polygon is the zero vector', () => {
    expect(newellNormal([v(0, 0, 0), v(1, 0, 0), v(2, 0, 0)])).toEqual(v(0, 0, 0));
  });
});

describe('room helpers', () => {
  it('createRoom rounds, copies overrides and rejects bad sizes', () => {
    const ov = { east: 'internalWall' as const };
    const r = createRoom({
      name: 'a',
      x: 0.1 + 0.2,
      y: 0,
      width: 1.0000004,
      depth: 1,
      base: 0,
      height: 1,
      typeOverrides: ov,
    });
    expect(r.x).toBe(0.3);
    expect(r.width).toBe(1);
    expect(r.typeOverrides).toEqual(ov);
    expect(r.typeOverrides).not.toBe(ov);
    expect(r.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(() =>
      createRoom({ name: 'a', x: 0, y: 0, width: 0, depth: 1, base: 0, height: 1 }),
    ).toThrow(RangeError);
    expect(() =>
      createRoom({ name: 'a', x: NaN, y: 0, width: 1, depth: 1, base: 0, height: 1 }),
    ).toThrow(RangeError);
    expect(() =>
      createRoom({
        name: 'a',
        x: 0,
        y: 0,
        width: 1,
        depth: 1,
        base: 0,
        height: 1,
        typeOverrides: { east: 'bogus' as never },
      }),
    ).toThrow(RangeError);
  });
  it('bounds', () => {
    const a = createRoom({
      id: 'a',
      name: 'a',
      x: 0,
      y: 0,
      width: 2,
      depth: 3,
      base: 0,
      height: 4,
    });
    const b = createRoom({
      id: 'b',
      name: 'b',
      x: -1,
      y: 5,
      width: 1,
      depth: 1,
      base: 2,
      height: 1,
    });
    expect(roomBounds(a)).toEqual({ min: v(0, 0, 0), max: v(2, 3, 4) });
    expect(modelBounds([a, b])).toEqual({ min: v(-1, 0, 0), max: v(2, 6, 4) });
    expect(modelBounds([])).toBeNull();
  });
  it('faceKey helpers', () => {
    expect(isFaceKey('top')).toBe(true);
    expect(isFaceKey('constructor')).toBe(false);
    expect(isFaceKey(3)).toBe(false);
    for (const f of FACE_ORDER) expect(oppositeFace(oppositeFace(f))).toBe(f);
    expect(() => oppositeFace('toString' as FaceKey)).toThrow(RangeError);
    expect(() => faceNormal('__proto__' as FaceKey)).toThrow(RangeError);
  });
  it('faceNormal returns a fresh object', () => {
    const n = faceNormal('east');
    n.x = 5;
    expect(faceNormal('east').x).toBe(1);
  });
});
