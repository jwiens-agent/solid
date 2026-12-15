// PartsList (PLAN T35 AC 3, D64): rows, total, the overlap note, and display sums in IP and SI.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  getPartHighlight,
  getPartHighlightState,
  setPartHighlight,
} from '../../canvas/partHighlight';
import { surfaceParts } from '../../model/parts';
import { box, modelOf } from '../../model/testFixtures';
import { deriveSurfaces } from '../../model/surfaces';
import type { FaceKey, Room } from '../../model/types';
import type { UnitSystem } from '../../model/units';
import { OVERLAP_NOTE, PartsList, displayAreas } from './PartsList';

afterEach(() => {
  cleanup();
  setPartHighlight(null);
});

function show(rooms: Room[], roomId: string, face: FaceKey, system: UnitSystem) {
  const set = deriveSurfaces(modelOf(...rooms));
  const surface = set.get(`${roomId}:${face}`)!;
  render(<PartsList surface={surface} set={set} rooms={rooms} system={system} />);
  return { surface, set };
}
const num = (t: string | null) => parseFloat((t ?? '').replace(/[^\d.-]/g, ''));
const areas = () => screen.getAllByTestId('part-area').map((e) => e.textContent);

describe('PartsList', () => {
  const rooms = [box(0, 0, 4, 3, 0, 3, 'A'), box(4, 1, 4, 1, 0, 3, 'B')];

  it('lists a Surface part naming the partner and an Outdoors part, with the total', () => {
    show(rooms, 'A', 'east', 'si');
    const rows = screen.getAllByTestId('part-row');
    expect(rows.map((r) => r.getAttribute('data-part-index'))).toEqual(['0', '1']);
    expect(within(rows[0]!).getByTestId('part-boundary').textContent).toBe('Surface');
    expect(within(rows[0]!).getByTestId('part-partner').textContent).toBe('B · Wall 4');
    expect(areas()).toEqual(['3.00 m²', '6.00 m²']);
    expect(within(rows[1]!).getByTestId('part-boundary').textContent).toBe('Outdoors');
    expect(screen.getByTestId('parts-total-value').textContent).toBe('9.00 m²');
    expect(screen.queryByTestId('parts-note')).toBeNull();
  });

  it('shows one part for a lone surface', () => {
    show([box(0, 0, 4, 3, 0, 3, 'A')], 'A', 'bottom', 'si');
    expect(screen.getAllByTestId('part-row')).toHaveLength(1);
    expect(screen.getByTestId('part-boundary').textContent).toBe('Ground');
  });

  it('shows the overlap note instead of the total when partners overlap', () => {
    show(
      [box(0, 0, 4, 6, 0, 3, 'A'), box(4, 0, 4, 3, 0, 3, 'B'), box(4, 2, 4, 3, 0, 3, 'C')],
      'A',
      'east',
      'si',
    );
    expect(screen.getByTestId('parts-note').textContent).toBe(OVERLAP_NOTE);
    expect(screen.queryByTestId('parts-total')).toBeNull();
    expect(areas()).toEqual(['9.00 m²', '9.00 m²', '3.00 m²']);
  });

  it.each(['ip', 'si'] as const)(
    'displayed parts sum to the displayed area within one last digit (%s)',
    (system) => {
      // Awkward sizes so each part rounds the wrong way when rounded on its own.
      for (let i = 1; i <= 40; i++) {
        const w = 0.3048 * (1 + i * 0.137);
        const set = deriveSurfaces(
          modelOf(
            box(0, 0, 4, 3 + i * 0.0173, 0, 3.111, 'A'),
            box(4, 0.4 + i * 0.0031, 4, w, 0, 3.111, 'B'),
            box(4, 2 + i * 0.0021, 4, 0.37 + i * 0.011, 0, 3.111, 'C'),
          ),
        );
        const surface = set.get('A:east')!;
        const result = surfaceParts(surface, set);
        if (result.overlapping) continue;
        const shown = displayAreas(result, surface.area, system);
        const total = num(shown.total);
        const sumShown = shown.parts.reduce((a, t) => a + num(t), 0);
        // An exposed part absorbs the rounding, so the rows add up exactly.
        expect(Math.abs(sumShown - total)).toBeLessThanOrEqual(1e-6);
      }
    },
  );

  it.each(['ip', 'si'] as const)(
    'partners tiling the whole wall add up to the total within one digit each (%s)',
    (system) => {
      const ys = [0, 0.5, 1, 1.5, 2, 6];
      const rooms = [box(0, 0, 4, 2, 0, 3, 'A')];
      for (let i = 0; i < 5; i++) rooms.push(box(4, ys[i]!, 4, ys[i + 1]! - ys[i]!, 0, 3, `P${i}`));
      const set = deriveSurfaces(modelOf(...rooms));
      const surface = set.get('A:east')!;
      const result = surfaceParts(surface, set, rooms);
      expect(result.overlapping).toBe(false);
      const shown = displayAreas(result, surface.area, system);
      const sumShown = shown.parts.reduce((a, t) => a + num(t), 0);
      expect(Math.abs(sumShown - num(shown.total))).toBeLessThanOrEqual(1e-6);
      result.parts.forEach((p, i) => {
        const own = num(displayAreas({ ...result, parts: [p] }, p.area, system).parts[0]!);
        expect(Math.abs(num(shown.parts[i]!) - own)).toBeLessThanOrEqual(0.01 + 1e-6);
      });
    },
  );

  // Round 1 regression: the exposed row used to absorb every partner's rounding error.
  it.each([
    [14, 'si', ['7.01', '7.01', '7.01', '7.00', '7.00', '6.97'], '42.00'],
    [14, 'ip', ['75.41', '75.41', '75.40', '75.40', '75.40', '75.06'], '452.08'],
    [11.6805, 'si', ['7.01', '7.01', '7.01', '7.00', '7.00', '0.01'], '35.04'],
    [11.6805, 'ip', ['75.41', '75.41', '75.40', '75.40', '75.40', '0.16'], '377.18'],
  ] as const)(
    'five 2.3351 m partners on a %s m wall: every row is its own value to one digit (%s)',
    (len, system, expected, total) => {
      const rooms = [box(0, 0, 4, len, 0, 3, 'A')];
      for (let i = 0; i < 5; i++) rooms.push(box(4, i * 2.3351, 4, 2.3351, 0, 3, `P${i}`));
      const set = deriveSurfaces(modelOf(...rooms));
      const surface = set.get('A:east')!;
      const result = surfaceParts(surface, set, rooms);
      expect(result.overlapping).toBe(false);
      expect(result.parts).toHaveLength(6);
      const shown = displayAreas(result, surface.area, system);
      expect(shown.parts.map((t) => t.split(' ')[0])).toEqual([...expected]);
      expect(num(shown.total)).toBe(parseFloat(total));
      const factor = system === 'ip' ? 10.763910416709722 : 1;
      let sum = 0;
      shown.parts.forEach((t, i) => {
        const v = num(t);
        sum += Math.round(v * 100);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(Math.abs(v - result.parts[i]!.area * factor)).toBeLessThan(0.01);
      });
      expect(sum).toBe(Math.round(parseFloat(total) * 100));
    },
  );

  // Round 2 (Q24): a 0.4 mm overlap between partners shows the note; touching partners do not.
  const fiveOn = (depth: number) => [
    box(0, 0, 4, 5, 0, 3, 'A'),
    ...[0, 1, 2, 3, 4].map((i) => box(4, i * 0.928632, 4, depth, 0, 3, `P${i}`)),
  ];

  it('round 2 case a: 0.4 mm partner overlap shows the note and no Total (IP)', () => {
    show(fiveOn(0.929032), 'A', 'east', 'ip');
    expect(screen.getByTestId('parts-note').textContent).toBe(OVERLAP_NOTE);
    expect(OVERLAP_NOTE).toBe('Parts overlap because rooms overlap');
    expect(screen.queryByTestId('parts-total')).toBeNull();
    expect(screen.queryByTestId('parts-total-value')).toBeNull();
  });

  it('round 2 case b: touching partners show Total 161.46 ft² that the rows sum to (IP)', () => {
    show(fiveOn(0.928632), 'A', 'east', 'ip');
    expect(screen.queryByTestId('parts-note')).toBeNull();
    expect(screen.getByTestId('parts-total-value').textContent).toBe('161.46 ft²');
    const rows = screen.getAllByTestId('part-row');
    expect(rows.map((r) => r.getAttribute('data-part-index'))).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
    ]);
    expect(areas()).toEqual([
      '29.99 ft²',
      '29.99 ft²',
      '29.99 ft²',
      '29.99 ft²',
      '29.98 ft²',
      '11.52 ft²',
    ]);
    const cents = areas().reduce((a, t) => a + Math.round(num(t) * 100), 0);
    expect(cents).toBe(16146);
  });

  it('IP areas are in ft²', () => {
    show(rooms, 'A', 'east', 'ip');
    expect(areas().every((t) => t!.endsWith('ft²'))).toBe(true);
    expect(screen.getByTestId('parts-total-value').textContent).toMatch(/ft²$/);
  });
});

describe('PartsList hover highlight (T36)', () => {
  const rooms = [box(0, 0, 4, 3, 0, 3, 'A'), box(4, 1, 4, 1, 0, 3, 'B')];

  it("entering a row sets that part's rectangles and the normal; leaving clears them", () => {
    const { surface, set } = show(rooms, 'A', 'east', 'si');
    const parts = surfaceParts(surface, set, rooms).parts;
    const rows = screen.getAllByTestId('part-row');
    fireEvent.pointerEnter(rows[0]!);
    expect(getPartHighlight()).toEqual(parts[0]!.rects);
    expect(getPartHighlightState()!.normal).toEqual(surface.normal);
    fireEvent.pointerLeave(rows[0]!);
    expect(getPartHighlight()).toBeNull();
    fireEvent.pointerEnter(rows[1]!);
    expect(getPartHighlight()).toEqual(parts[1]!.rects);
    expect(getPartHighlight()).not.toEqual(parts[0]!.rects);
  });

  it('clears the highlight when the list goes away (selection change)', () => {
    show(rooms, 'A', 'east', 'si');
    fireEvent.pointerEnter(screen.getAllByTestId('part-row')[1]!);
    expect(getPartHighlight()).not.toBeNull();
    cleanup();
    expect(getPartHighlight()).toBeNull();
  });
});
