// Tester (T35 round 1): architect fixture through the rendered component, a sweep of
// wall lengths and partner widths, and the unchanged single-part / Q24 overlapping cases.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { surfaceParts } from '../../model/parts';
import { box, modelOf } from '../../model/testFixtures';
import { deriveSurfaces } from '../../model/surfaces';
import type { Room } from '../../model/types';
import type { UnitSystem } from '../../model/units';
import { PartsList, displayAreas } from './PartsList';

afterEach(cleanup);
const num = (t: string) => parseFloat(t.replace(/[^\d.-]/g, ''));
const IP = 10.763910416709722;

function fixture(len: number, w = 2.3351, n = 5) {
  const rooms: Room[] = [box(0, 0, 4, len, 0, 3, 'A')];
  for (let i = 0; i < n; i++) rooms.push(box(4, i * w, 4, w, 0, 3, `P${i}`));
  const set = deriveSurfaces(modelOf(...rooms));
  const surface = set.get('A:east')!;
  return { rooms, set, surface, result: surfaceParts(surface, set, rooms) };
}

describe('T35 round 1 tester: architect fixture, rendered rows', () => {
  const cases: [number, UnitSystem, string[], string][] = [
    [14, 'si', ['7.01', '7.01', '7.01', '7.00', '7.00', '6.97'], '42.00 m²'],
    [14, 'ip', ['75.41', '75.41', '75.40', '75.40', '75.40', '75.06'], '452.08 ft²'],
    [11.6805, 'si', ['7.01', '7.01', '7.01', '7.00', '7.00', '0.01'], '35.04 m²'],
    [11.6805, 'ip', ['75.41', '75.41', '75.40', '75.40', '75.40', '0.16'], '377.18 ft²'],
  ];
  it.each(cases)('%s m %s', (len, system, rows, total) => {
    const { rooms, set, surface } = fixture(len);
    render(<PartsList surface={surface} set={set} rooms={rooms} system={system} />);
    const li = screen.getAllByTestId('part-row');
    expect(li.map((r) => r.getAttribute('data-part-index'))).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
    const shown = screen
      .getAllByTestId('part-area')
      .map((e) => (e.textContent ?? '').split(' ')[0]);
    expect(shown).toEqual(rows);
    expect(screen.getByTestId('parts-total-value').textContent).toBe(total);
  });
});

describe('T35 round 1 tester: properties over a sweep', () => {
  it.each(['si', 'ip'] as const)('floor/ceil, non-negative, exact sum, stable (%s)', (system) => {
    const f = system === 'ip' ? IP : 1;
    let checked = 0;
    for (const w of [0.3333, 0.77, 1.2345, 2.3351, 3.1]) {
      for (let len = 3; len <= 20; len += 0.6173) {
        const n = Math.max(1, Math.floor((len * 0.9) / w));
        const { surface, result } = fixture(len, w, n);
        if (result.overlapping || result.parts.length < 2) continue;
        const shown = displayAreas(result, surface.area, system);
        const vals = shown.parts.map(num);
        let sum = 0;
        vals.forEach((v, i) => {
          sum += Math.round(v * 100);
          const exact = result.parts[i]!.area * f;
          expect(v).toBeGreaterThanOrEqual(0);
          expect(Math.abs(v - exact)).toBeLessThan(0.01 + 1e-9);
        });
        expect(sum).toBe(Math.round(num(shown.total) * 100));
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('exact ties go to the earlier part', () => {
    // four partners of 0.005 m² rows would tie; use a hand-built result with equal fractions
    const mk = (a: number) => ({ area: a, boundary: 'surface' as const });
    const result = { overlapping: false, parts: [mk(1.005), mk(1.005), mk(1.005)] } as never;
    const shown = displayAreas(result, 3.015, 'si');
    expect(shown.parts.map(num).reduce((a, b) => a + Math.round(b * 100), 0)).toBe(
      Math.round(num(shown.total) * 100),
    );
    const v = shown.parts.map((t) => Math.round(num(t) * 100));
    expect(v[0]!).toBeGreaterThanOrEqual(v[2]!);
  });
});

describe('T35 round 1 tester: unchanged cases', () => {
  it('single part is rounded on its own', () => {
    const { surface, set, rooms } = fixture(14, 2.3351, 0);
    const result = surfaceParts(surface, set, rooms);
    expect(result.parts).toHaveLength(1);
    const shown = displayAreas(result, surface.area, 'si');
    expect(shown.parts).toEqual([shown.total]);
  });

  it('Q24 overlapping rows are each rounded on their own', () => {
    const rooms = [
      box(0, 0, 4, 6.3337, 0, 3, 'A'),
      box(4, 0, 4, 3.3337, 0, 3, 'B'),
      box(4, 2, 4, 3.3337, 0, 3, 'C'),
    ];
    const set = deriveSurfaces(modelOf(...rooms));
    const surface = set.get('A:east')!;
    const result = surfaceParts(surface, set, rooms);
    expect(result.overlapping).toBe(true);
    for (const system of ['si', 'ip'] as const) {
      const shown = displayAreas(result, surface.area, system);
      result.parts.forEach((p, i) => {
        const own = displayAreas({ ...result, parts: [p] }, p.area, system).parts[0];
        expect(shown.parts[i]).toBe(own);
      });
    }
  });
});
