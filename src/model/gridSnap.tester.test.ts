// T32 tester: independent checks of the grid-line rules (AC1, AC2 room part, AC3).
import { describe, expect, it } from 'vitest';
import {
  isOnGrid,
  nearestGridLine,
  nextGridLine,
  nudgeGroupDelta,
  snapGroupDelta,
  snapRoomsToGrid,
} from './gridSnap';
import { checkSurfaceInvariants } from './invariants';
import { box, modelOf } from './testFixtures';

const IP = 0.3048;
describe('tester: gridSnap rules', () => {
  it('on-grid 1e-7 off moves a full step both ways, IP and SI, negative coords', () => {
    expect(nextGridLine(-1 + 1e-7, 0.5, -1)).toBe(-1.5);
    expect(nextGridLine(-1 - 1e-7, 0.5, 1)).toBe(-0.5);
    expect(nextGridLine(2 * IP + 1e-7, IP, 1)).toBe(0.9144);
    expect(nextGridLine(0, 0.5, -1)).toBe(-0.5);
  });
  it('off-grid goes to first line beyond; shift is tenth line', () => {
    expect(nextGridLine(0.7, 0.5, 1)).toBe(1);
    expect(nextGridLine(0.7, 0.5, -1)).toBe(0.5);
    expect(nextGridLine(-0.7, 0.5, 1)).toBe(-0.5);
    expect(nextGridLine(-0.7, 0.5, -1)).toBe(-1);
    expect(nextGridLine(0.7, 0.5, 1, 10)).toBe(5.5);
    expect(nextGridLine(1, 0.5, 1, 10)).toBe(6);
    expect(nextGridLine(0.1, IP, 1, 10)).toBe(3.048);
  });
  it('rounds to 1e-6 and nearest line is correct', () => {
    expect(nextGridLine(0.1, IP, 1)).toBe(0.3048);
    expect(nearestGridLine(0.76, 0.5)).toBe(1);
    expect(nearestGridLine(-0.74, 0.5)).toBe(-0.5);
    expect(isOnGrid(nearestGridLine(7.7, IP), IP)).toBe(true);
    expect(() => nextGridLine(1, 0, 1)).toThrow();
  });
  it('group delta uses the lowest corner, not each room corner', () => {
    const a = box(0.7, 0, 2, 3, 0, 3, 'A');
    const b = box(5.2, 0, 2, 3, 0, 3, 'B');
    expect(snapGroupDelta([a, b], 'x', 0.1, 0.5, true)).toBe(0.3); // 0.8 -> 1.0
    expect(nudgeGroupDelta([a, b], 'x', 1, 1, 0.5)).toBe(0.3); // lowest 0.7 -> 1
    expect(nudgeGroupDelta([a, b], 'x', -1, 1, 0.5)).toBe(-0.2);
    expect(snapGroupDelta([a, b], 'x', 0.123, 0.5, false)).toBe(0.123);
  });
  it('snapping rooms keeps a shared wall shared and invariants clean', () => {
    const m = modelOf(box(0, 0, 4.1, 3, 0, 3, 'A'), box(4.1, 0, 3.9, 3, 0, 3, 'B'));
    const ids = m.rooms.map((r) => r.id);
    const { model } = snapRoomsToGrid(m, ids, 0.5);
    expect(checkSurfaceInvariants(model)).toEqual([]);
    for (const r of model.rooms) {
      for (const v of [r.x, r.x + r.width, r.y, r.y + r.depth]) expect(isOnGrid(v, 0.5)).toBe(true);
    }
    const [a, b] = model.rooms;
    expect(a!.x + a!.width).toBeCloseTo(b!.x, 6);
  });
});
