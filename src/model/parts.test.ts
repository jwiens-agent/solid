// surfaceParts (PLAN T35, D64): parts from the stored overlaps; AC 1 and the exposedBoundary move.
import { describe, expect, it } from 'vitest';
import { surfaceParts } from './parts';
import { box, modelOf } from './testFixtures';
import { deriveSurfaces, exposedBoundary } from './surfaces';
import type { FaceKey, Room } from './types';

function partsOf(rooms: Room[], roomId: string, face: FaceKey) {
  const set = deriveSurfaces(modelOf(...rooms));
  const s = set.get(`${roomId}:${face}`)!;
  return { s, ...surfaceParts(s, set, rooms) };
}
const sum = (xs: readonly { area: number }[]) => xs.reduce((a, p) => a + p.area, 0);

describe('surfaceParts', () => {
  it('a lone wall is one Outdoors part with the whole area', () => {
    const { s, parts, overlapping } = partsOf([box(0, 0, 4, 3, 0, 3, 'a')], 'a', 'east');
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ boundary: 'outdoors', area: s.area });
    expect(parts[0]!.partner).toBeUndefined();
    expect(parts[0]!.rects).toHaveLength(1);
    expect(overlapping).toBe(false);
  });

  it('a fully shared wall is one Surface part naming the partner', () => {
    const { s, parts } = partsOf(
      [box(0, 0, 4, 3, 0, 3, 'a'), box(4, 0, 4, 3, 0, 3, 'b')],
      'a',
      'east',
    );
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatchObject({ boundary: 'surface', area: s.area });
    expect(parts[0]!.partner).toMatchObject({
      roomId: 'b',
      roomName: 'b',
      face: 'west',
      surfaceName: 'Wall 4',
    });
  });

  it('B against part of A: a Surface part and an Outdoors part summing to the wall', () => {
    const { s, parts, overlapping } = partsOf(
      [box(0, 0, 4, 3, 0, 3, 'a'), box(4, 1, 4, 1, 0, 3, 'b')],
      'a',
      'east',
    );
    expect(parts.map((p) => p.boundary)).toEqual(['surface', 'outdoors']);
    expect(parts[0]!.area).toBeCloseTo(3, 9);
    expect(parts[1]!.area).toBeCloseTo(6, 9);
    expect(Math.abs(sum(parts) - s.area)).toBeLessThan(1e-9);
    expect(overlapping).toBe(false);
  });

  it('two partners on one wall: two Surface parts and the exposed rest', () => {
    const { s, parts } = partsOf(
      [box(0, 0, 4, 6, 0, 3, 'a'), box(4, 0, 4, 1, 0, 3, 'b'), box(4, 4, 4, 1, 0, 3, 'c')],
      'a',
      'east',
    );
    expect(parts.map((p) => p.boundary)).toEqual(['surface', 'surface', 'outdoors']);
    expect(parts.map((p) => p.area)).toEqual([3, 3, 12]);
    expect(Math.abs(sum(parts) - s.area)).toBeLessThan(1e-9);
    // the exposed part's rectangles tile the rest
    const exposed = parts[2]!;
    expect(exposed.rects.length).toBeGreaterThan(1);
    for (const r of exposed.rects) expect(r.every((v) => v.x === 4)).toBe(true);
  });

  it('a floor at base 0 partly above a below-grade room: Surface and Ground parts', () => {
    const { s, parts } = partsOf(
      [box(0, 0, 4, 4, 0, 3, 'a'), box(0, 0, 2, 4, -3, 3, 'b')],
      'a',
      'bottom',
    );
    expect(parts.map((p) => p.boundary)).toEqual(['surface', 'ground']);
    expect(parts[0]!.partner?.surfaceName).toBe('Ceiling 1');
    expect(Math.abs(sum(parts) - s.area)).toBeLessThan(1e-9);
  });

  it('a lone floor above base 0 is Outdoors, at base 0 is Ground', () => {
    expect(partsOf([box(0, 0, 4, 4, 0, 3, 'a')], 'a', 'bottom').parts[0]!.boundary).toBe('ground');
    expect(partsOf([box(0, 0, 4, 4, 1, 3, 'a')], 'a', 'bottom').parts[0]!.boundary).toBe(
      'outdoors',
    );
  });

  it('overlapping partners: the exposed part uses the union and the overlap flag is set', () => {
    const { s, parts, overlapping } = partsOf(
      [box(0, 0, 4, 6, 0, 3, 'a'), box(4, 0, 4, 3, 0, 3, 'b'), box(4, 2, 4, 3, 0, 3, 'c')],
      'a',
      'east',
    );
    expect(overlapping).toBe(true);
    expect(parts.map((p) => p.area)).toEqual([9, 9, 3]);
    // union is y 0..5 = 15 m² of 18
    expect(parts[2]!.area).toBeCloseTo(s.area - 15, 9);
  });

  it('touching partners are not overlapping', () => {
    const r = partsOf(
      [box(0, 0, 4, 6, 0, 3, 'a'), box(4, 0, 4, 3, 0, 3, 'b'), box(4, 3, 4, 3, 0, 3, 'c')],
      'a',
      'east',
    );
    expect(r.overlapping).toBe(false);
    expect(r.parts).toHaveLength(2);
  });

  // Round 2 (Q24): any real overlap between partners flags the note, however thin.
  const fiveOn = (depth: number) => [
    box(0, 0, 4, 5, 0, 3, 'A'),
    ...[0, 1, 2, 3, 4].map((i) => box(4, i * 0.928632, 4, depth, 0, 3, `P${i}`)),
  ];

  it('flags partners that overlap by 0.4 mm (round 2 case a)', () => {
    const r = partsOf(fiveOn(0.929032), 'A', 'east');
    expect(r.overlapping).toBe(true);
    expect(r.parts).toHaveLength(6);
    r.parts.slice(0, 5).forEach((p, i) => {
      expect(p.area).toBe(r.s.partners[i]!.area);
    });
  });

  it('does not flag partners that only touch (round 2 case b)', () => {
    expect(partsOf(fiveOn(0.928632), 'A', 'east').overlapping).toBe(false);
  });

  it('does not flag partners that meet only at a corner (round 2 case c)', () => {
    const r = partsOf(
      [box(0, 0, 4, 5, 0, 3, 'A'), box(4, 0, 4, 1, 0, 1.5, 'B'), box(4, 1, 4, 1, 1.5, 1.5, 'C')],
      'A',
      'east',
    );
    expect(r.overlapping).toBe(false);
  });
});

describe('exposedBoundary', () => {
  it('is Ground for a floor at or below base 0, Outdoors otherwise', () => {
    expect(exposedBoundary({ base: 0 }, 'bottom')).toBe('ground');
    expect(exposedBoundary({ base: -3 }, 'bottom')).toBe('ground');
    expect(exposedBoundary({ base: 0.5 }, 'bottom')).toBe('outdoors');
    expect(exposedBoundary({ base: 0 }, 'top')).toBe('outdoors');
    expect(exposedBoundary({ base: 0 }, 'east')).toBe('outdoors');
  });
});
