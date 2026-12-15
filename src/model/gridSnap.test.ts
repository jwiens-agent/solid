// T32 AC1, AC3 (model part), build step 5: the grid-line rules (D56, D57, D58).
import { describe, expect, it } from 'vitest';
import { checkSurfaceInvariants } from './invariants';
import {
  isOnGrid,
  nearestGridLine,
  nextGridLine,
  nudgeGroupDelta,
  snapGroupDelta,
  snapRoomsToGrid,
  snapSurfacesToGrid,
} from './gridSnap';
import { pushFace, snapPushDistance } from './ops';
import { deriveSurfaces } from './surfaces';
import { box, fixtures, modelOf } from './testFixtures';

const IP = 0.3048;
const SI = 0.5;

describe('isOnGrid (D56)', () => {
  it('accepts multiples and values within 1e-6 m of one', () => {
    expect(isOnGrid(0, SI)).toBe(true);
    expect(isOnGrid(1.5, SI)).toBe(true);
    expect(isOnGrid(1.5 + 1e-7, SI)).toBe(true);
    expect(isOnGrid(1.5 - 1e-7, SI)).toBe(true);
    expect(isOnGrid(-2, SI)).toBe(true);
    expect(isOnGrid(3 * IP, IP)).toBe(true);
  });
  it('rejects values further than 1e-6 m from every line', () => {
    expect(isOnGrid(1.5 + 2e-6, SI)).toBe(false);
    expect(isOnGrid(0.7, SI)).toBe(false);
    expect(isOnGrid(-0.7, SI)).toBe(false);
  });
});

describe('nextGridLine (D56)', () => {
  it('moves an on-grid value one full step, including 1e-7 m off', () => {
    expect(nextGridLine(1, SI, 1)).toBe(1.5);
    expect(nextGridLine(1, SI, -1)).toBe(0.5);
    expect(nextGridLine(1 + 1e-7, SI, 1)).toBe(1.5);
    expect(nextGridLine(1 - 1e-7, SI, -1)).toBe(0.5);
  });
  it('moves an off-grid value to the first line beyond it in each direction', () => {
    expect(nextGridLine(0.7, SI, 1)).toBe(1);
    expect(nextGridLine(0.7, SI, -1)).toBe(0.5);
    expect(nextGridLine(-0.7, SI, 1)).toBe(-0.5);
    expect(nextGridLine(-0.7, SI, -1)).toBe(-1);
  });
  it('count 10 lands on the tenth line, counting the first as the first', () => {
    expect(nextGridLine(0, SI, 1, 10)).toBe(5);
    expect(nextGridLine(0.7, SI, 1, 10)).toBe(5.5);
    expect(nextGridLine(0.7, SI, -1, 10)).toBe(-4);
  });
  it('works on the IP grid and rounds to 1e-6 m', () => {
    expect(nextGridLine(0, IP, 1)).toBe(0.3048);
    expect(nextGridLine(0.3048, IP, 1)).toBe(0.6096);
    expect(nextGridLine(0.4, IP, 1)).toBe(0.6096);
    expect(nextGridLine(0.4, IP, -1)).toBe(0.3048);
    expect(nextGridLine(0, IP, 1, 10)).toBe(3.048);
    expect(nextGridLine(0, IP, -1, 3)).toBe(-0.9144);
  });
  it('never returns negative zero', () => {
    expect(Object.is(nextGridLine(-0.5, SI, 1), 0)).toBe(true);
  });
  it('rejects bad arguments', () => {
    expect(() => nextGridLine(0, 0, 1)).toThrow(RangeError);
    expect(() => nextGridLine(0, SI, 1, 0)).toThrow(RangeError);
    expect(() => nextGridLine(0, SI, 2 as never)).toThrow(RangeError);
  });
});

describe('nearestGridLine', () => {
  it('rounds to the nearest line and to 1e-6 m', () => {
    expect(nearestGridLine(0.7, SI)).toBe(0.5);
    expect(nearestGridLine(0.8, SI)).toBe(1);
    expect(nearestGridLine(-0.7, SI)).toBe(-0.5);
    expect(nearestGridLine(0.4, IP)).toBe(0.3048);
    expect(nearestGridLine(0.5, IP)).toBe(0.6096);
  });
});

describe('snapGroupDelta and nudgeGroupDelta (D57)', () => {
  const rooms = [box(0.7, 2, 4, 3, 0, 3, 'A'), box(5, 0.2, 4, 3, 0.4, 3, 'B')];
  it('snaps the group lowest corner and gives every room one delta', () => {
    expect(snapGroupDelta(rooms, 'x', 0.1, SI, true)).toBe(0.3); // 0.8 -> 1.0
    expect(snapGroupDelta(rooms, 'y', 0.1, SI, true)).toBe(0.3); // 0.3 -> 0.5
    expect(snapGroupDelta(rooms, 'z', 0.3, SI, true)).toBe(0.5); // lowest base 0 (room A): 0.3 -> 0.5
  });
  it('uses the lowest corner of the group, not each room', () => {
    expect(snapGroupDelta(rooms, 'x', 0.2, SI, true)).toBe(0.3); // A: 0.9 -> 1; B alone would give 0
  });
  it('is the raw delta with snapping off', () => {
    expect(snapGroupDelta(rooms, 'x', 0.123, SI, false)).toBe(0.123);
  });
  it('nudges the lowest corner to the next line in either direction', () => {
    expect(nudgeGroupDelta(rooms, 'x', 1, 1, SI)).toBe(0.3); // 0.7 -> 1
    expect(nudgeGroupDelta(rooms, 'x', -1, 1, SI)).toBe(-0.2); // 0.7 -> 0.5
    expect(nudgeGroupDelta(rooms, 'y', 1, 10, SI)).toBe(4.8); // 0.2 -> 5 (tenth line)
  });
});

describe('Snap selection to grid on rooms (D58)', () => {
  it('puts every face of an off-grid room on a line', () => {
    const m = modelOf(box(0.2, 0.3, 4.1, 2.9, 0.1, 3.2, 'A'));
    const { model, blockedBy } = snapRoomsToGrid(m, ['A'], SI);
    const a = model.rooms[0]!;
    for (const v of [a.x, a.y, a.base, a.x + a.width, a.y + a.depth, a.base + a.height]) {
      expect(isOnGrid(v, SI), String(v)).toBe(true);
    }
    expect(blockedBy).toEqual([]);
  });
  it('a room thinner than half a step ends exactly one step thick', () => {
    const m = modelOf(box(0.1, 0, 0.2, 3, 0, 3, 'A'));
    const a = snapRoomsToGrid(m, ['A'], SI).model.rooms[0]!;
    expect(a.x).toBe(0);
    expect(a.width).toBe(SI);
  });
  it('a thin room that straddles the rounding point grows without being clamped', () => {
    const m = modelOf(box(0.6, 0, 0.8, 3, 0, 3, 'A')); // 0.6..1.4 on a 1 m grid
    const a = snapRoomsToGrid(m, ['A'], 1).model.rooms[0]!;
    expect([a.x, a.width]).toEqual([1, 1]);
  });
  it('a wall shared with an unselected room moves in both rooms and stays shared', () => {
    const m = modelOf(box(0, 0, 4.3, 3, 0, 3, 'A'), box(4.3, 0, 4, 3, 0, 3, 'B'));
    const r = snapRoomsToGrid(m, ['A'], SI);
    const [a, b] = r.model.rooms;
    expect(a!.x + a!.width).toBe(4.5);
    expect(b!.x).toBe(4.5);
    expect(b!.width).toBe(3.8);
    expect(
      deriveSurfaces(r.model)
        .get('A:east')!
        .partners.map((p) => p.surfaceId),
    ).toEqual(['B:west']);
    expect(checkSurfaceInvariants(r.model)).toEqual([]);
  });
  it('no change returns the same model', () => {
    const m = modelOf(box(0, 0, 4, 3, 0, 3, 'A'));
    expect(snapRoomsToGrid(m, ['A'], SI).model).toBe(m);
  });
  it('names the room whose size stopped a face (R5.9 clamp)', () => {
    // Wall at 4.6 would go to 5 on a 1 m grid, leaving Thin (4.6..5.8) only 0.8 thick.
    const m = modelOf(box(0, 0, 4.6, 3, 0, 3, 'A'), box(4.6, 0, 1.2, 3, 0, 3, 'Thin'));
    const r = snapRoomsToGrid(m, ['A'], 1);
    expect(r.blockedBy).toContain('Thin');
    expect(checkSurfaceInvariants(r.model)).toEqual([]);
  });
});

describe('Snap selection to grid on surfaces (D58)', () => {
  it('a selected surface goes to its nearest line', () => {
    const m = modelOf(box(0, 0, 4.3, 3, 0, 3, 'A'));
    const r = snapSurfacesToGrid(m, [{ roomId: 'A', face: 'east' }], SI);
    expect(r.model.rooms[0]!.width).toBe(4.5);
  });
  it('moves a partner set once, in both rooms', () => {
    const m = modelOf(box(0, 0, 4.3, 3, 0, 3, 'A'), box(4.3, 0, 4, 3, 0, 3, 'B'));
    const r = snapSurfacesToGrid(
      m,
      [
        { roomId: 'A', face: 'east' },
        { roomId: 'B', face: 'west' },
      ],
      SI,
    );
    expect(r.model.rooms.map((x) => [x.x, x.width])).toEqual([
      [0, 4.5],
      [4.5, 3.8],
    ]);
  });
  it('nothing to do returns the same model', () => {
    const m = fixtures.F1();
    expect(snapSurfacesToGrid(m, [{ roomId: 'A', face: 'east' }], 1).model).toBe(m);
  });
});

describe('a surface drag already ends on absolute grid lines (T32 build step 5, D56)', () => {
  it('from an off-grid start the pushed face lands on a line, with a partner too', () => {
    const m = modelOf(box(0, 0, 4.3, 3, 0, 3, 'A'), box(4.3, 0, 4, 3, 0, 3, 'B'));
    for (const raw of [0.1, 0.3, 0.45, -0.4]) {
      const d = snapPushDistance(m, 'A', 'east', raw, SI, true);
      const next = pushFace(m, 'A', 'east', d, SI);
      const a = next.rooms[0]!;
      expect(isOnGrid(a.x + a.width, SI), `raw ${raw}`).toBe(true);
      expect(next.rooms[1]!.x).toBe(a.x + a.width);
    }
  });
});

describe('D56 tolerance boundary', () => {
  it('counts a value exactly 1e-6 m from a line as on the grid, and 2e-6 m as off', () => {
    expect(isOnGrid(3.000001, 1)).toBe(true);
    expect(isOnGrid(2.999999, 1)).toBe(true);
    expect(isOnGrid(3.000002, 1)).toBe(false);
    expect(isOnGrid(2.999998, 1)).toBe(false);
    expect(isOnGrid(0.304802, 0.304801)).toBe(true);
  });
});
