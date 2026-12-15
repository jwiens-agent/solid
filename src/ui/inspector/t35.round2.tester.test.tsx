// T35 round 2 (tester): architect cases a/b/c through deriveSurfaces -> surfaceParts -> displayAreas and the rendered list, IP and SI.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { surfaceParts } from '../../model/parts';
import { box, modelOf } from '../../model/testFixtures';
import { deriveSurfaces } from '../../model/surfaces';
import type { Room } from '../../model/types';
import type { UnitSystem } from '../../model/units';
import { OVERLAP_NOTE, PartsList, displayAreas } from './PartsList';

afterEach(cleanup);
const five = (depth: number): Room[] => [
  box(0, 0, 4, 5, 0, 3, 'A'),
  ...[0, 1, 2, 3, 4].map((i) => box(4, i * 0.928632, 4, depth, 0, 3, `P${i}`)),
];
const corner = (): Room[] => [
  box(0, 0, 4, 5, 0, 3, 'A'),
  box(4, 0, 4, 1, 0, 1.5, 'B'),
  box(4, 1, 4, 1, 1.5, 1.5, 'C'),
];
function run(rooms: Room[], system: UnitSystem) {
  const set = deriveSurfaces(modelOf(...rooms));
  const surface = set.get('A:east')!;
  const res = surfaceParts(surface, set, rooms);
  const disp = displayAreas(res, surface.area, system);
  render(<PartsList surface={surface} set={set} rooms={rooms} system={system} />);
  return { res, disp, surface };
}
const areas = () => screen.getAllByTestId('part-area').map((e) => e.textContent);

describe('T35 round 2 tester', () => {
  it.each(['ip', 'si'] as const)(
    '(a) 0.4 mm overlap flagged, own areas kept, note and no total (%s)',
    (sys) => {
      const { res, surface } = run(five(0.929032), sys);
      expect(res.overlapping).toBe(true);
      const set = deriveSurfaces(modelOf(...five(0.929032)));
      res.parts
        .slice(0, 5)
        .forEach((p, i) => expect(p.area).toBe(set.get('A:east')!.partners[i]!.area));
      expect(surface.area).toBeCloseTo(15, 6);
      expect(screen.getByTestId('parts-note').textContent).toBe(OVERLAP_NOTE);
      expect(screen.queryByTestId('parts-total')).toBeNull();
      expect(screen.queryByTestId('parts-total-value')).toBeNull();
    },
  );
  it('(a) IP rows are the own-area rows (30.00 x5 style), no reconcile claim', () => {
    run(five(0.929032), 'ip');
    expect(areas()).toHaveLength(6);
    expect(
      areas()
        .slice(0, 5)
        .every((t) => t === '30.00 ft²'),
    ).toBe(true);
  });
  it('(b) touching IP: Total 161.46 ft2, rows 29.99x4, 29.98, 11.52 summing exactly', () => {
    const { res, disp } = run(five(0.928632), 'ip');
    expect(res.overlapping).toBe(false);
    expect(disp.total).toBe('161.46 ft²');
    expect(areas()).toEqual([
      '29.99 ft²',
      '29.99 ft²',
      '29.99 ft²',
      '29.99 ft²',
      '29.98 ft²',
      '11.52 ft²',
    ]);
    expect(screen.getByTestId('parts-total-value').textContent).toBe('161.46 ft²');
    expect(screen.queryByTestId('parts-note')).toBeNull();
    const cents = areas().reduce((a, t) => a + Math.round(parseFloat(t!) * 100), 0);
    expect(cents).toBe(16146);
  });
  it('(b) touching SI: total 15.00 m2, rows sum exactly', () => {
    const { res, disp } = run(five(0.928632), 'si');
    expect(res.overlapping).toBe(false);
    expect(disp.total).toBe('15.00 m²');
    const cents = disp.parts.reduce((a, t) => a + Math.round(parseFloat(t) * 100), 0);
    expect(cents).toBe(1500);
    expect(screen.queryByTestId('parts-note')).toBeNull();
  });
  it.each(['ip', 'si'] as const)(
    '(c) corner-only not flagged, no note, total shown (%s)',
    (sys) => {
      const { res, disp } = run(corner(), sys);
      expect(res.overlapping).toBe(false);
      expect(screen.queryByTestId('parts-note')).toBeNull();
      expect(screen.getByTestId('parts-total-value').textContent).toBe(disp.total);
    },
  );
});
