// Tester cases for T35 (D64): randomized sums, world rects, display sums in IP and SI, no mutation.
import { describe, expect, it } from 'vitest';
import { displayAreas } from '../ui/inspector/PartsList';
import { surfaceParts } from './parts';
import { box, deepFreeze, modelOf } from './testFixtures';
import { deriveSurfaces } from './surfaces';
import type { Room } from './types';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

/** A at origin, 1-3 partners on its east wall at quarter-metre offsets. */
function layout(rand: () => number): Room[] {
  const q = (n: number) => Math.round(n * 4) / 4;
  const depth = 2 + Math.floor(rand() * 5);
  const rooms: Room[] = [box(0, 0, 4, depth, 0, 3, 'a')];
  const n = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const y = q(-1 + rand() * (depth + 1));
    const d = q(0.5 + rand() * 3);
    rooms.push(box(4, y, 4, d, 0, 3, `p${i}`));
  }
  return rooms;
}

describe('surfaceParts (tester)', () => {
  it('random layouts: parts sum to the wall unless flagged overlapping; rects lie in the wall', () => {
    const rand = rng(35);
    for (let i = 0; i < 300; i++) {
      const rooms = layout(rand);
      const set = deriveSurfaces(deepFreeze(modelOf(...rooms)));
      const s = set.get('a:east')!;
      const r = surfaceParts(s, set, rooms);
      const total = r.parts.reduce((a, p) => a + p.area, 0);
      if (!r.overlapping) expect(Math.abs(total - s.area)).toBeLessThan(1e-6);
      else expect(total).toBeGreaterThan(s.area - 1e-6);
      const exposed = r.parts.find((p) => !p.partner);
      if (exposed) {
        let rectArea = 0;
        for (const rect of exposed.rects) {
          expect(rect).toHaveLength(4);
          expect(rect.every((v) => v.x === 4)).toBe(true);
          const ys = rect.map((v) => v.y);
          const zs = rect.map((v) => v.z);
          expect(Math.min(...ys)).toBeGreaterThanOrEqual(-1e-9);
          expect(Math.max(...ys)).toBeLessThanOrEqual(rooms[0]!.depth + 1e-9);
          rectArea += (Math.max(...ys) - Math.min(...ys)) * (Math.max(...zs) - Math.min(...zs));
        }
        expect(rectArea).toBeCloseTo(exposed.area, 6);
      }
    }
  });

  it('displayed parts sum to the displayed total in IP and SI for random layouts', () => {
    const rand = rng(99);
    for (let i = 0; i < 300; i++) {
      const rooms = layout(rand);
      const set = deriveSurfaces(modelOf(...rooms));
      const s = set.get('a:east')!;
      const r = surfaceParts(s, set, rooms);
      for (const sys of ['si', 'ip'] as const) {
        const d = displayAreas(r, s.area, sys);
        if (r.overlapping || !r.parts.some((p) => !p.partner)) continue; // tiling-only case: see display test
        const sum = d.parts.reduce((a, t) => a + Math.round(parseFloat(t) * 100), 0);
        expect(sum, JSON.stringify({ sys, d, areas: r.parts.map((p) => p.area) })).toBe(
          Math.round(parseFloat(d.total) * 100),
        );
      }
    }
  });

  it('does not mutate its inputs (display only)', () => {
    const rooms = [box(0, 0, 4, 3, 0, 3, 'a'), box(4, 1, 4, 1, 0, 3, 'b')];
    const set = deriveSurfaces(deepFreeze(modelOf(...rooms)));
    const before = JSON.stringify(['a:east', 'b:west'].map((id) => set.get(id)));
    surfaceParts(set.get('a:east')!, set, rooms);
    expect(JSON.stringify(['a:east', 'b:west'].map((id) => set.get(id)))).toBe(before);
  });

  it('a partner overlapping the whole wall plus a second one inside: no exposed part', () => {
    const rooms = [
      box(0, 0, 4, 3, 0, 3, 'a'),
      box(4, 0, 4, 3, 0, 3, 'b'),
      box(4, 1, 4, 1, 0, 3, 'c'),
    ];
    const set = deriveSurfaces(modelOf(...rooms));
    const r = surfaceParts(set.get('a:east')!, set, rooms);
    expect(r.overlapping).toBe(true);
    expect(r.parts.every((p) => p.partner)).toBe(true);
  });
});
