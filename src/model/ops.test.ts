import { describe, expect, it } from 'vitest';
import {
  addRoom,
  addRooms,
  clearTypeOverride,
  deleteRooms,
  duplicateRooms,
  moveRooms,
  pushFace,
  setRoomProps,
  setSiteSettings,
  setTypeOverride,
  snapPushDistance,
  snapValue,
} from './ops';
import { deriveSurfaces } from './surfaces';
import { box, deepFreeze, fixtures, modelOf } from './testFixtures';
import type { Model, Room } from './types';

const room = (m: Model, id: string): Room => {
  const r = m.rooms.find((x) => x.id === id);
  if (!r) throw new Error(id);
  return r;
};
const dims = (r: Room) => [r.x, r.y, r.base, r.width, r.depth, r.height];

describe('pushFace: one room (R5.6, R5.7)', () => {
  it('pushing a wall out by one step grows the room by one step; pulling in shrinks it', () => {
    const m = fixtures.S1(); // A: 4 x 3 x 3
    expect(dims(room(pushFace(m, 'A', 'east', 1, 1), 'A'))).toEqual([0, 0, 0, 5, 3, 3]);
    expect(dims(room(pushFace(m, 'A', 'east', -1, 1), 'A'))).toEqual([0, 0, 0, 3, 3, 3]);
    expect(dims(room(pushFace(m, 'A', 'west', -1, 1), 'A'))).toEqual([1, 0, 0, 3, 3, 3]);
    expect(dims(room(pushFace(m, 'A', 'west', 1, 1), 'A'))).toEqual([-1, 0, 0, 5, 3, 3]);
    expect(dims(room(pushFace(m, 'A', 'north', 1, 1), 'A'))).toEqual([0, 0, 0, 4, 4, 3]);
    expect(dims(room(pushFace(m, 'A', 'south', 1, 1), 'A'))).toEqual([0, -1, 0, 4, 4, 3]);
    expect(dims(room(pushFace(m, 'A', 'south', -1, 1), 'A'))).toEqual([0, 1, 0, 4, 2, 3]);
  });

  it('top and bottom change the height or the base', () => {
    const m = fixtures.S1();
    expect(dims(room(pushFace(m, 'A', 'top', 1, 1), 'A'))).toEqual([0, 0, 0, 4, 3, 4]);
    expect(dims(room(pushFace(m, 'A', 'top', -1, 1), 'A'))).toEqual([0, 0, 0, 4, 3, 2]);
    expect(dims(room(pushFace(m, 'A', 'bottom', -1, 1), 'A'))).toEqual([0, 0, 1, 4, 3, 2]);
    expect(dims(room(pushFace(m, 'A', 'bottom', 1, 1), 'A'))).toEqual([0, 0, -1, 4, 3, 4]);
  });

  it('a zero distance, or one that rounds to zero, changes nothing', () => {
    const m = fixtures.S1();
    expect(pushFace(m, 'A', 'east', 0, 1)).toBe(m);
    expect(pushFace(m, 'A', 'east', 4e-7, 1)).toBe(m);
  });

  it('does not touch the other rooms (same objects)', () => {
    const m = fixtures.C3gap();
    const out = pushFace(m, 'A', 'north', 1, 1);
    expect(room(out, 'B')).toBe(room(m, 'B'));
    expect(out.rooms).not.toBe(m.rooms);
    expect(out.site).toBe(m.site);
  });
});

describe('pushFace: shared walls (R5.8, D10)', () => {
  it('moves the partner wall too, so the rooms stay adjacent', () => {
    const m = fixtures.F1();
    const out = pushFace(m, 'A', 'east', 1, 1);
    expect(dims(room(out, 'A'))).toEqual([0, 0, 0, 5, 3, 3]);
    expect(dims(room(out, 'B'))).toEqual([5, 0, 0, 3, 3, 3]); // B's west wall moved, east stays
    const east = deriveSurfaces(out).get('A:east')!;
    expect(east.type.effective).toBe('internalWall');
    expect(east.partners.map((p) => p.surfaceId)).toEqual(['B:west']);
    expect(east.partners[0]!.full).toBe(true);
  });

  it('pulling A in moves B outward, from either side', () => {
    const m = fixtures.F1();
    expect(dims(room(pushFace(m, 'A', 'east', -1, 1), 'B'))).toEqual([3, 0, 0, 5, 3, 3]);
    const fromB = pushFace(m, 'B', 'west', -1, 1);
    expect(dims(room(fromB, 'A'))).toEqual([0, 0, 0, 5, 3, 3]);
    expect(dims(room(fromB, 'B'))).toEqual([5, 0, 0, 3, 3, 3]);
  });

  it('three rooms in a row along the same plane all move together', () => {
    const m = fixtures.T2(); // L east wall faces R1 and R2 west walls
    const out = pushFace(m, 'L', 'east', 1, 1);
    expect(room(out, 'L').width).toBe(5);
    expect(room(out, 'R1').x).toBe(5);
    expect(room(out, 'R2').x).toBe(5);
    const fromR2 = pushFace(m, 'R2', 'west', 1, 1);
    expect(room(fromR2, 'L').width).toBe(3);
    expect(room(fromR2, 'R1').x).toBe(3);
    expect(room(fromR2, 'R2').x).toBe(3);
  });

  it('a partner reached only through another partner still moves (transitive)', () => {
    const m = modelOf(
      box(0, 0, 4, 3, 0, 3, 'A'),
      box(4, 0, 4, 3, 0, 3, 'B'),
      box(4, 3, 4, 3, 0, 3, 'C'), // C:west is in B:west's plane, not linked to A:east
      box(0, 3, 4, 3, 0, 3, 'D'), // D:east is linked to C:west
    );
    const out = pushFace(m, 'A', 'east', 1, 1);
    // A:east -> B:west. D:east -> C:west is a separate pair and stays put.
    expect(room(out, 'B').x).toBe(5);
    expect(room(out, 'C').x).toBe(4);
    const viaD = pushFace(m, 'D', 'east', 1, 1);
    expect(room(viaD, 'C').x).toBe(5);
    expect(room(viaD, 'B').x).toBe(4);
  });

  it('a wall overridden to internal with no partner moves alone', () => {
    const m = setTypeOverride(fixtures.S1(), 'A', 'east', 'internalWall');
    const out = pushFace(m, 'A', 'east', 1, 1);
    expect(room(out, 'A').width).toBe(5);
    expect(room(out, 'A').typeOverrides).toEqual({ east: 'internalWall' });
  });

  it('a wall overridden to external that has a partner still moves its partner (D29)', () => {
    const m = setTypeOverride(fixtures.F1(), 'A', 'east', 'externalWall');
    const out = pushFace(m, 'A', 'east', 1, 1);
    expect(room(out, 'B').x).toBe(5);
    const fromB = setTypeOverride(fixtures.F1(), 'B', 'west', 'externalWall');
    expect(room(pushFace(fromB, 'B', 'west', -1, 1), 'A').width).toBe(5);
  });

  it('shared top and bottom faces move together', () => {
    const m = fixtures.ST1(); // A below U
    const out = pushFace(m, 'A', 'top', 1, 1);
    expect(room(out, 'A').height).toBe(4);
    expect(room(out, 'U').base).toBe(4);
    expect(room(out, 'U').height).toBe(2);
  });
});

describe('pushFace: clamp (R5.9)', () => {
  it('pulling a wall past the opposite wall leaves exactly one grid step', () => {
    const m = fixtures.S1();
    expect(room(pushFace(m, 'A', 'east', -10, 1), 'A').width).toBe(1);
    expect(room(pushFace(m, 'A', 'west', -10, 1), 'A').width).toBe(1);
    expect(room(pushFace(m, 'A', 'west', -10, 1), 'A').x).toBe(3);
    expect(room(pushFace(m, 'A', 'north', -10, 1), 'A').depth).toBe(1);
    expect(room(pushFace(m, 'A', 'top', -10, 1), 'A').height).toBe(1);
    const down = pushFace(m, 'A', 'bottom', -10, 1);
    expect(room(down, 'A').height).toBe(1);
    expect(room(down, 'A').base).toBe(2);
  });

  it('a clamp on a non-integer grid is exact', () => {
    const m = modelOf(box(0, 0, 4, 3, 0, 3, 'A'));
    const out = pushFace(m, 'A', 'east', -99, 0.3048);
    expect(room(out, 'A').width).toBe(0.3048);
  });

  it('a shared move that would collapse the neighbour is clamped for both', () => {
    const m = fixtures.F1(); // B is 4 wide
    const out = pushFace(m, 'A', 'east', 10, 1);
    expect(room(out, 'B').width).toBe(1);
    expect(room(out, 'A').width).toBe(4 + 3);
    expect(room(out, 'B').x).toBe(7);
    // and the other way: A collapses first
    const back = pushFace(m, 'A', 'east', -10, 1);
    expect(room(back, 'A').width).toBe(1);
    expect(room(back, 'B').x).toBe(1);
    expect(room(back, 'B').width).toBe(7);
  });

  it('with three rooms the smallest limits all of them', () => {
    const m = modelOf(
      box(0, 0, 4, 6, 0, 3, 'L'),
      box(4, 0, 6, 3, 0, 3, 'R1'),
      box(4, 3, 2, 3, 0, 3, 'R2'),
    );
    const out = pushFace(m, 'L', 'east', 10, 1);
    expect(room(out, 'R2').width).toBe(1);
    expect(room(out, 'R1').width).toBe(5); // 6 - 1, moved by the same distance as R2
    expect(room(out, 'L').width).toBe(5);
  });

  it('a size already below the grid may grow but not shrink', () => {
    const m = modelOf(box(0, 0, 0.5, 3, 0, 3, 'A'));
    expect(pushFace(m, 'A', 'east', -0.1, 1)).toBe(m);
    expect(room(pushFace(m, 'A', 'east', 1, 1), 'A').width).toBe(1.5);
  });
});

describe('snapping (R5.6)', () => {
  it('snapValue is absolute on the grid when snap is on', () => {
    expect(snapValue(1.4, 1, true)).toBe(1);
    expect(snapValue(1.6, 1, true)).toBe(2);
    expect(snapValue(-0.6, 1, true)).toBe(-1);
    expect(snapValue(0.4, 0.3048, true)).toBe(0.3048);
    expect(snapValue(0.7, 0.3048, true)).toBe(0.6096);
    expect(Object.is(snapValue(-0.1, 1, true), 0)).toBe(true);
  });
  it('snapValue is the identity when snap is off', () => {
    expect(snapValue(1.37, 1, false)).toBe(1.37);
    expect(snapValue(1.37, 0, false)).toBe(1.37);
  });
  it('snapValue rejects a bad grid or value when snapping', () => {
    expect(() => snapValue(1, 0, true)).toThrow(RangeError);
    expect(() => snapValue(1, NaN, true)).toThrow(RangeError);
    expect(() => snapValue(NaN, 1, true)).toThrow(RangeError);
  });
  it('snapPushDistance puts the face coordinate on the grid', () => {
    const m = modelOf(box(0.5, 0, 4, 3, 0, 3, 'A'));
    // east face is at x = 4.5; a raw push of 0.7 would reach 5.2, which snaps to 5
    expect(snapPushDistance(m, 'A', 'east', 0.7, 1, true)).toBe(0.5);
    // west face at x = 0.5; pushing it by -0.7 reaches -0.2, which snaps to 0 (distance -0.5)
    expect(snapPushDistance(m, 'A', 'west', -0.7, 1, true)).toBe(-0.5);
    expect(snapPushDistance(m, 'A', 'east', 0.7, 1, false)).toBe(0.7);
    // top face at z = 3, raw 0.4 stays at 3
    expect(snapPushDistance(m, 'A', 'top', 0.4, 1, true)).toBe(0);
  });
});

describe('moveRooms and duplicateRooms (R5.7, R5.10)', () => {
  it('moveRooms changes x and y only', () => {
    const m = fixtures.F1();
    const out = moveRooms(m, ['B'], { x: 1, y: -2 });
    expect(dims(room(out, 'B'))).toEqual([5, -2, 0, 4, 3, 3]);
    expect(room(out, 'A')).toBe(room(m, 'A'));
    // a z in the offset is ignored by design: the type only has x and y
    const z = moveRooms(m, [room(m, 'B')], { x: 0.5, ...{ z: 9 } });
    expect(room(z, 'B').base).toBe(0);
    expect(room(z, 'B').x).toBe(4.5);
  });
  it('moveRooms ignores unknown ids and moves the listed rooms only', () => {
    const m = fixtures.R3();
    const out = moveRooms(m, ['A', 'C', 'nope'], { y: 1 });
    expect(room(out, 'A').y).toBe(1);
    expect(room(out, 'B').y).toBe(0);
    expect(room(out, 'C').y).toBe(1);
    expect(moveRooms(m, ['nope'], { x: 1 })).toBe(m);
  });
  it('moveRooms with a zero or missing offset changes nothing', () => {
    const m = fixtures.F1();
    expect(moveRooms(m, ['A'], { x: 0, y: 0 })).toBe(m);
    expect(moveRooms(m, ['A'], {})).toBe(m);
    expect(moveRooms(m, [], { x: 1 })).toBe(m);
  });
  it('moveRooms rejects non-finite offsets before changing anything', () => {
    const m = fixtures.F1();
    expect(() => moveRooms(m, ['A'], { x: NaN })).toThrow(RangeError);
    expect(() => moveRooms(m, ['A'], { y: Infinity })).toThrow(RangeError);
  });

  it('duplicateRooms gives new ids, " copy" names, kept overrides and the offset in x, y, z', () => {
    const src = box(1, 2, 4, 3, 0.5, 3, 'A', { east: 'internalWall' });
    const [copy] = duplicateRooms([src], { x: 1, y: 2, z: 3 });
    expect(copy!.id).not.toBe('A');
    expect(copy!.name).toBe('A copy');
    expect(dims(copy!)).toEqual([2, 4, 3.5, 4, 3, 3]);
    expect(copy!.typeOverrides).toEqual({ east: 'internalWall' });
    expect(copy!.typeOverrides).not.toBe(src.typeOverrides);
    const ids = duplicateRooms([src, src], {}).map((r) => r.id);
    expect(new Set(ids).size).toBe(2);
  });
  it('a zero offset gives exactly the same coordinates', () => {
    const src = box(0.3048, 0.6096, 4.572, 3.048, 0.3048, 3.048, 'A');
    const [copy] = duplicateRooms([src], { x: 0, y: 0, z: 0 });
    expect(dims(copy!)).toEqual(dims(src));
  });
  it('uses the id factory when given, and rejects bad offsets', () => {
    let n = 0;
    const out = duplicateRooms([box(0, 0, 1, 1, 0, 1, 'A')], {}, { newId: () => `c${++n}` });
    expect(out[0]!.id).toBe('c1');
    expect(() => duplicateRooms([box(0, 0, 1, 1)], { z: NaN })).toThrow(RangeError);
  });
  it('the copies add cleanly and make a neighbour (F1 + B shifted)', () => {
    const m = fixtures.F1();
    const out = addRooms(m, duplicateRooms([room(m, 'B')], { x: 4 }));
    expect(out.rooms).toHaveLength(3);
    expect(out.rooms[2]!.x).toBe(8);
  });
});

describe('addRoom, addRooms, deleteRooms', () => {
  it('addRoom appends a validated copy and leaves the input alone', () => {
    const m = fixtures.S1();
    const init = { id: 'N', name: 'N', x: 0.1234567, y: 0, width: 2, depth: 2, base: 0, height: 3 };
    const out = addRoom(m, init);
    expect(out.rooms).toHaveLength(2);
    expect(out.rooms[1]).not.toBe(init);
    expect(out.rooms[1]!.x).toBe(0.123457);
    expect(m.rooms).toHaveLength(1);
  });
  it('addRoom rejects a duplicate id and a bad size, changing nothing', () => {
    const m = fixtures.S1();
    expect(() =>
      addRoom(m, { id: 'A', name: 'x', x: 0, y: 0, width: 1, depth: 1, base: 0, height: 1 }),
    ).toThrow(/already exists/);
    expect(() =>
      addRoom(m, { id: 'Z', name: 'x', x: 0, y: 0, width: 0, depth: 1, base: 0, height: 1 }),
    ).toThrow(RangeError);
    // all-or-nothing: the valid first room is not added when the second is bad
    expect(() =>
      addRooms(m, [
        { id: 'Y', name: 'y', x: 0, y: 0, width: 1, depth: 1, base: 0, height: 1 },
        { id: 'Y', name: 'y', x: 0, y: 0, width: 1, depth: 1, base: 0, height: 1 },
      ]),
    ).toThrow(/already exists/);
    expect(addRooms(m, [])).toBe(m);
  });
  it('deleteRooms removes the listed rooms; unknown ids change nothing', () => {
    const m = fixtures.R3();
    const out = deleteRooms(m, ['B']);
    expect(out.rooms.map((r) => r.id)).toEqual(['A', 'C']);
    expect(deleteRooms(m, ['zzz'])).toBe(m);
    expect(deleteRooms(m, [])).toBe(m);
    expect(deleteRooms(m, ['A', 'B', 'C']).rooms).toEqual([]);
  });
});

describe('setRoomProps', () => {
  it('sets the name, base, height, width and depth', () => {
    const m = fixtures.S1();
    const out = setRoomProps(m, 'A', { name: 'Hall', base: 1, height: 2.5, width: 5, depth: 6 }, 1);
    expect(room(out, 'A')).toMatchObject({
      name: 'Hall',
      base: 1,
      height: 2.5,
      width: 5,
      depth: 6,
      x: 0,
      y: 0,
    });
  });
  it('clamps sizes like pushFace when a grid is given, and needs > 0 without one', () => {
    const m = fixtures.S1();
    expect(room(setRoomProps(m, 'A', { width: 0.2 }, 1), 'A').width).toBe(1);
    expect(room(setRoomProps(m, 'A', { depth: -5, height: 0 }, 1), 'A')).toMatchObject({
      depth: 1,
      height: 1,
    });
    expect(() => setRoomProps(m, 'A', { width: 0 })).toThrow(RangeError);
    expect(room(setRoomProps(m, 'A', { width: 0.2 }), 'A').width).toBe(0.2);
  });
  it('returns the same model when nothing changes', () => {
    const m = fixtures.S1();
    expect(setRoomProps(m, 'A', {})).toBe(m);
    expect(setRoomProps(m, 'A', { name: 'A', width: 4, base: 0 }, 1)).toBe(m);
    expect(setRoomProps(m, 'A', { width: 4.0000001 }, 1)).toBe(m); // rounds to 4
  });
  it('validates before changing anything', () => {
    const m = fixtures.S1();
    expect(() => setRoomProps(m, 'A', { name: 'ok', width: NaN })).toThrow(RangeError);
    expect(() => setRoomProps(m, 'A', { name: '' })).toThrow(RangeError);
    expect(() => setRoomProps(m, 'A', { name: 3 as unknown as string })).toThrow(RangeError);
    expect(() => setRoomProps(m, 'A', { x: 1 } as never)).toThrow(/Unknown room property/);
    expect(() => setRoomProps(m, 'nope', { name: 'q' })).toThrow(/No room/);
    expect(() => setRoomProps(m, 'A', { width: 1 }, 0)).toThrow(RangeError);
  });
  it('does not read inherited properties', () => {
    const m = fixtures.S1();
    const props = Object.create({ name: 'inherited' }) as object;
    expect(setRoomProps(m, 'A', props)).toBe(m);
  });
});

describe('type overrides', () => {
  it('sets, replaces and clears an override, keeping the others', () => {
    let m = fixtures.S1();
    m = setTypeOverride(m, 'A', 'east', 'internalWall');
    m = setTypeOverride(m, 'A', 'top', 'ceiling');
    expect(room(m, 'A').typeOverrides).toEqual({ east: 'internalWall', top: 'ceiling' });
    m = setTypeOverride(m, 'A', 'east', 'externalWall');
    expect(room(m, 'A').typeOverrides.east).toBe('externalWall');
    m = clearTypeOverride(m, 'A', 'east');
    expect(room(m, 'A').typeOverrides).toEqual({ top: 'ceiling' });
    expect(Object.hasOwn(room(m, 'A').typeOverrides, 'east')).toBe(false);
  });
  it('returns the same model when nothing changes', () => {
    const m = setTypeOverride(fixtures.S1(), 'A', 'east', 'internalWall');
    expect(setTypeOverride(m, 'A', 'east', 'internalWall')).toBe(m);
    expect(clearTypeOverride(m, 'A', 'west')).toBe(m);
    expect(clearTypeOverride(fixtures.S1(), 'A', 'west')).toEqual(fixtures.S1());
  });
  it('rejects bad faces, types and rooms', () => {
    const m = fixtures.S1();
    expect(() => setTypeOverride(m, 'A', 'up' as never, 'roof')).toThrow(RangeError);
    expect(() => setTypeOverride(m, 'A', 'east', 'wall' as never)).toThrow(RangeError);
    expect(() => setTypeOverride(m, 'nope', 'east', 'roof')).toThrow(/No room/);
    expect(() => clearTypeOverride(m, 'A', 'constructor' as never)).toThrow(RangeError);
  });
});

describe('every operation: same object when nothing changed, never mutates (AC 6)', () => {
  it('no-op calls return the same model object, on frozen inputs', () => {
    const m = fixtures.F1();
    expect(pushFace(m, 'A', 'east', 0, 1)).toBe(m);
    expect(moveRooms(m, ['A'], { x: 0 })).toBe(m);
    expect(deleteRooms(m, ['x'])).toBe(m);
    expect(setRoomProps(m, 'A', {})).toBe(m);
    expect(setTypeOverride(m, 'A', 'east', 'externalWall')).not.toBe(m);
    expect(clearTypeOverride(m, 'A', 'east')).toBe(m);
    expect(addRooms(m, [])).toBe(m);
    expect(setSiteSettings(m, {})).toBe(m);
  });

  it('changing operations return a NEW rooms array and leave the input unchanged', () => {
    const m = fixtures.F1();
    const before = structuredClone(m);
    const outs = [
      pushFace(m, 'A', 'east', 1, 1),
      moveRooms(m, ['A'], { x: 1 }),
      deleteRooms(m, ['A']),
      setRoomProps(m, 'A', { name: 'Q' }),
      setTypeOverride(m, 'A', 'east', 'externalWall'),
      addRoom(m, { name: 'N', x: 9, y: 9, width: 1, depth: 1, base: 0, height: 1 }),
    ];
    for (const out of outs) {
      expect(out).not.toBe(m);
      expect(out.rooms).not.toBe(m.rooms);
    }
    expect(m).toEqual(before);
    expect(Object.isFrozen(m)).toBe(true);
  });

  it('works when the caller later freezes the result (outputs share no mutable state with inputs)', () => {
    const m = fixtures.F1();
    const out = deepFreeze(pushFace(m, 'A', 'east', 1, 1));
    expect(Object.isFrozen(out)).toBe(true);
    expect(Object.isFrozen(m.rooms[0])).toBe(true);
  });

  it('the model holds plain data only', () => {
    let m = fixtures.F1();
    m = pushFace(m, 'A', 'east', 1, 1);
    m = moveRooms(m, ['B'], { y: 1 });
    m = addRooms(m, duplicateRooms([room(m, 'B')], { z: 3 }));
    m = setSiteSettings(m, { northAngle: 10, site: { name: 'x' } });
    expect(JSON.parse(JSON.stringify(m))).toEqual(m);
    expect(structuredClone(m)).toEqual(m);
  });
});

describe('float drift (K6)', () => {
  it('1000 nudges of one grid step out and back leave exact numbers', () => {
    const g = 0.3048;
    let m = modelOf(box(0, 0, 3.048, 3.048, 0, 3.048, 'A'));
    for (let i = 0; i < 1000; i++) m = pushFace(m, 'A', 'east', g, g);
    for (let i = 0; i < 1000; i++) m = pushFace(m, 'A', 'east', -g, g);
    expect(room(m, 'A').width).toBe(3.048);
    for (let i = 0; i < 1000; i++) m = moveRooms(m, ['A'], { x: g, y: -g });
    expect(room(m, 'A').x).toBe(304.8);
    expect(room(m, 'A').y).toBe(-304.8);
    for (const r of m.rooms) {
      for (const v of dims(r)) expect(Math.round(v * 1e6) / 1e6).toBe(v);
    }
  });
  it('shared pushes keep two rooms exactly adjacent through a long sequence', () => {
    const g = 0.3048;
    let m = modelOf(box(0, 0, 4, 3, 0, 3, 'A'), box(4, 0, 4, 3, 0, 3, 'B'));
    for (let i = 0; i < 500; i++) m = pushFace(m, 'A', 'east', i % 2 ? -g : g, g);
    const a = room(m, 'A');
    const b = room(m, 'B');
    expect(a.x + a.width).toBe(b.x);
    expect(b.x + b.width).toBe(8);
  });
});

describe('argument validation for push', () => {
  it('rejects bad arguments before doing anything', () => {
    const m = fixtures.F1();
    expect(() => pushFace(m, 'A', 'east', NaN, 1)).toThrow(RangeError);
    expect(() => pushFace(m, 'A', 'east', Infinity, 1)).toThrow(RangeError);
    expect(() => pushFace(m, 'A', 'east', 1, 0)).toThrow(RangeError);
    expect(() => pushFace(m, 'A', 'east', 1, -1)).toThrow(RangeError);
    expect(() => pushFace(m, 'A', 'sideways' as never, 1, 1)).toThrow(RangeError);
    expect(() => pushFace(m, 'A', 'toString' as never, 1, 1)).toThrow(RangeError);
    expect(() => pushFace(m, 'nope', 'east', 1, 1)).toThrow(/No room/);
    expect(() => pushFace(m, 'constructor', 'east', 1, 1)).toThrow(/No room/);
  });
});
