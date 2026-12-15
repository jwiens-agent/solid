import { expect, it } from 'vitest';
import { displayAreas } from '../ui/inspector/PartsList';
import { surfaceParts } from './parts';
import { box, modelOf } from './testFixtures';
import { deriveSurfaces } from './surfaces';
// AC3: displayed parts sum to the displayed total within one unit of the last digit.
it('partners tiling the whole wall: displayed drift is at most one last digit (IP and SI)', () => {
  let worst = 0,
    worstCase = '';
  for (let k = 2; k <= 5; k++)
    for (let seed = 0; seed < 200; seed++) {
      let s0 = seed * 7919 + k;
      const rnd = () => (s0 = (Math.imul(s0, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      const cuts = Array.from(
        { length: k - 1 },
        () => Math.round((0.25 + rnd() * 5.5) * 4) / 4,
      ).sort((a, b) => a - b);
      const ys = [0, ...cuts, 6];
      if (ys.some((y, i) => i && y - ys[i - 1]! < 0.25)) continue;
      const rooms = [box(0, 0, 4, 6, 0, 3, 'a')];
      for (let i = 0; i < ys.length - 1; i++)
        rooms.push(box(4, ys[i]!, 4, ys[i + 1]! - ys[i]!, 0, 3, `p${i}`));
      const set = deriveSurfaces(modelOf(...rooms));
      const s = set.get('a:east')!;
      const r = surfaceParts(s, set, rooms);
      for (const sys of ['ip', 'si'] as const) {
        const d = displayAreas(r, s.area, sys);
        const drift = Math.abs(
          d.parts.reduce((a, t) => a + Math.round(parseFloat(t) * 100), 0) -
            Math.round(parseFloat(d.total) * 100),
        );
        if (drift > worst) {
          worst = drift;
          worstCase = JSON.stringify({ sys, ys, d });
        }
      }
    }
  expect(worst, worstCase).toBeLessThanOrEqual(1);
});

// With an exposed part, the developer's display claim is exact: the rows add up to the total to the
// last digit. This is the case an independent-rounding mutation breaks (mutation check M3).
it('partners plus an exposed part: displayed parts sum exactly to the displayed total', () => {
  let drift = 0;
  for (let seed = 0; seed < 300; seed++) {
    let s0 = seed * 31 + 5;
    const rnd = () => (s0 = (Math.imul(s0, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const rooms = [box(0, 0, 4, 6, 0, 3, 'a')];
    let y = 0;
    for (let i = 0; i < 3; i++) {
      const d = Math.round((0.25 + rnd() * 1.2) * 4) / 4;
      rooms.push(box(4, y, 4, d, 0, 3, `p${i}`));
      y += d + 0.25; // a gap keeps an exposed part
    }
    const set = deriveSurfaces(modelOf(...rooms));
    const s = set.get('a:east')!;
    const r = surfaceParts(s, set, rooms);
    for (const sys of ['ip', 'si'] as const) {
      const d = displayAreas(r, s.area, sys);
      const sum = d.parts.reduce((a, t) => a + Math.round(parseFloat(t) * 100), 0);
      drift = Math.max(drift, Math.abs(sum - Math.round(parseFloat(d.total) * 100)));
    }
  }
  expect(drift).toBe(0);
});
