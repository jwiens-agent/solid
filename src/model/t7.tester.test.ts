// Tester-written tests for T7 (card t_a3273d8d), from PLAN T7 criteria 1-10, built on
// createRoom and the public API only (not the developer's box() fixtures).
import { describe, expect, it } from 'vitest';
import { deriveSurfaces } from './surfaces';
import { checkSurfaceInvariants } from './invariants';
import { createRoom } from './room';
import {
  addRoom,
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
import { normalizeNorthAngle, validateSite } from './site';
import type { Model, Room } from './types';

const G = 1;
function rm(id: string, x: number, y: number, w: number, d: number, base = 0, h = 3, o = {}): Room {
  return createRoom({ id, name: id, x, y, width: w, depth: d, base, height: h, typeOverrides: o });
}
function freeze<T>(v: T): T {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const k of Object.keys(v)) freeze((v as Record<string, unknown>)[k]);
  }
  return v;
}
const mk = (...rooms: Room[]): Model =>
  freeze({
    rooms,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
  });
const room = (m: Model, id: string): Room => m.rooms.find((r) => r.id === id)!;
const surf = (m: Model, id: string) => deriveSurfaces(m).get(id)!;
const ok = (m: Model) => expect(checkSurfaceInvariants(m)).toEqual([]);

const F1 = () => mk(rm('A', 0, 0, 4, 3), rm('B', 4, 0, 4, 3));
const P1 = () => mk(rm('A', 0, 0, 4, 3), rm('B', 4, 1, 4, 4));
const R3 = () => mk(rm('A', 0, 0, 4, 3), rm('B', 4, 0, 4, 3), rm('C', 8, 0, 4, 3));
const ST1 = () => mk(rm('A', 0, 0, 4, 3), rm('U', 0, 0, 4, 3, 3));

describe('AC1 push', () => {
  it('grows/shrinks every face by one step', () => {
    const m = mk(rm('A', 0, 0, 4, 3, 0, 3));
    expect(room(pushFace(m, 'A', 'east', 1, G), 'A').width).toBe(5);
    expect(room(pushFace(m, 'A', 'east', -1, G), 'A').width).toBe(3);
    const w = room(pushFace(m, 'A', 'west', 1, G), 'A');
    expect([w.x, w.width]).toEqual([-1, 5]);
    expect(room(pushFace(m, 'A', 'north', 1, G), 'A').depth).toBe(4);
    const s = room(pushFace(m, 'A', 'south', 1, G), 'A');
    expect([s.y, s.depth]).toEqual([-1, 4]);
    expect(room(pushFace(m, 'A', 'top', 1, G), 'A').height).toBe(4);
    const b = room(pushFace(m, 'A', 'bottom', 1, G), 'A');
    expect([b.base, b.height]).toEqual([-1, 4]);
    const b2 = room(pushFace(m, 'A', 'bottom', -1, G), 'A');
    expect([b2.base, b2.height]).toEqual([1, 2]);
  });
});

describe('AC2 shared wall', () => {
  it('moves the partner too and keeps the link internal', () => {
    const m = pushFace(F1(), 'A', 'east', 1, G);
    expect(room(m, 'A').width).toBe(5);
    expect(room(m, 'B').x).toBe(5);
    expect(room(m, 'B').width).toBe(3);
    expect(surf(m, 'A:east').type.effective).toBe('internalWall');
    expect(surf(m, 'A:east').partners.map((p) => p.surfaceId)).toEqual(['B:west']);
    ok(m);
  });
  it('moves all three rooms in a row', () => {
    const m = pushFace(R3(), 'A', 'east', 1, G);
    expect([room(m, 'B').x, room(m, 'B').width]).toEqual([5, 3]);
    ok(m);
    // pulling B's west wall in (east by 1) moves A's east wall with it
    const m2 = pushFace(R3(), 'B', 'west', -1, G);
    expect([room(m2, 'A').width, room(m2, 'B').x, room(m2, 'B').width]).toEqual([5, 5, 3]);
    ok(m2);
  });
  it('override rules (D29)', () => {
    const lone = mk(rm('A', 0, 0, 4, 3, 0, 3, { east: 'internalWall' }));
    expect(room(pushFace(lone, 'A', 'east', 1, G), 'A').width).toBe(5);
    const two = mk(rm('A', 0, 0, 4, 3, 0, 3, { east: 'externalWall' }), rm('B', 4, 0, 4, 3));
    const m = pushFace(two, 'A', 'east', 1, G);
    expect(room(m, 'B').x).toBe(5);
    ok(m);
  });
});

describe('AC3 clamp', () => {
  it('leaves exactly one step', () => {
    const m = pushFace(mk(rm('A', 0, 0, 4, 3)), 'A', 'east', -10, G);
    expect(room(m, 'A').width).toBe(1);
    const g = 0.3048;
    const m2 = pushFace(mk(rm('A', 0, 0, 4, 3)), 'A', 'north', -100, g);
    expect(room(m2, 'A').depth).toBe(g);
    const m3 = pushFace(mk(rm('A', 0, 0, 4, 3)), 'A', 'top', -100, G);
    expect(room(m3, 'A').height).toBe(1);
  });
  it('shared move that would collapse the neighbour is clamped for both', () => {
    // B is 2 wide; pulling A:east inward is fine, pushing A:east out shrinks B.
    const m0 = mk(rm('A', 0, 0, 4, 3), rm('B', 4, 0, 2, 3));
    const m = pushFace(m0, 'A', 'east', 10, G);
    expect(room(m, 'B').width).toBe(1);
    expect(room(m, 'A').width).toBe(5);
    expect(room(m, 'B').x).toBe(5);
    ok(m);
  });
});

describe('AC4 snapping', () => {
  it('snapValue', () => {
    expect(snapValue(1.4, 1, true)).toBe(1);
    expect(snapValue(1.6, 1, true)).toBe(2);
    expect(snapValue(1.37, 1, false)).toBe(1.37);
    expect(snapValue(-0.4, 1, true) + 0).toBe(0);
  });
  it('snapPushDistance lands on absolute grid coordinates', () => {
    const m = mk(rm('A', 0.5, 0, 4, 3)); // east plane at 4.5
    const d = snapPushDistance(m, 'A', 'east', 0.9, 1, true);
    expect(4.5 + d).toBeCloseTo(5, 9);
    const d2 = snapPushDistance(m, 'A', 'west', 0.8, 1, true); // west plane 0.5 -> -0.3 -> 0?
    expect(0.5 - d2).toBeCloseTo(0, 9);
    expect(snapPushDistance(m, 'A', 'east', 0.37, 1, false)).toBe(0.37);
  });
});

describe('AC5 duplicate/move', () => {
  it('copies', () => {
    const src = freeze([rm('A', 1, 2, 4, 3, 0, 3, { east: 'externalWall' })]);
    const [c] = duplicateRooms(src, { x: 4, y: 1, z: 3 });
    expect(c!.id).not.toBe('A');
    expect(c!.name).toBe('A copy');
    expect([c!.x, c!.y, c!.base, c!.width, c!.depth, c!.height]).toEqual([5, 3, 3, 4, 3, 3]);
    expect(c!.typeOverrides).toEqual({ east: 'externalWall' });
    expect(c!.typeOverrides).not.toBe(src[0]!.typeOverrides);
    const [z] = duplicateRooms(src, {});
    expect([z!.x, z!.y, z!.base]).toEqual([1, 2, 0]);
    expect(duplicateRooms(src, { x: 1 })[0]!.id).not.toBe(duplicateRooms(src, { x: 1 })[0]!.id);
  });
  it('moveRooms only x/y', () => {
    const m = moveRooms(F1(), ['B'], { x: 1, y: 2 });
    expect([room(m, 'B').x, room(m, 'B').y, room(m, 'B').base]).toEqual([5, 2, 0]);
    expect(room(m, 'A')).toEqual(room(F1(), 'A'));
  });
});

describe('AC6 no-op identity and purity', () => {
  it('returns the same model when nothing changes, new rooms array when something does', () => {
    const m = F1();
    expect(pushFace(m, 'A', 'east', 0, G)).toBe(m);
    expect(moveRooms(m, ['B'], { x: 0, y: 0 })).toBe(m);
    expect(moveRooms(m, [], { x: 1 })).toBe(m);
    expect(deleteRooms(m, [])).toBe(m);
    expect(deleteRooms(m, ['nope'])).toBe(m);
    expect(setRoomProps(m, 'A', { name: 'A' })).toBe(m);
    expect(setRoomProps(m, 'A', {})).toBe(m);
    expect(clearTypeOverride(m, 'A', 'east')).toBe(m);
    expect(setSiteSettings(m, {})).toBe(m);
    expect(setSiteSettings(m, { northAngle: 0 })).toBe(m);
    const o = setTypeOverride(m, 'A', 'east', 'externalWall');
    expect(o).not.toBe(m);
    expect(o.rooms).not.toBe(m.rooms);
    expect(setTypeOverride(o, 'A', 'east', 'externalWall')).toBe(o);
    expect(clearTypeOverride(o, 'A', 'east').rooms).not.toBe(o.rooms);
    expect(deleteRooms(m, ['A']).rooms).not.toBe(m.rooms);
    expect(addRoom(m, rm('Z', 20, 0, 1, 1)).rooms).not.toBe(m.rooms);
    expect(moveRooms(m, ['A'], { x: 1 }).rooms).not.toBe(m.rooms);
    // inputs are frozen, none of the above threw (strict mode) => no mutation
    expect(m.rooms).toHaveLength(2);
  });
  it('validates before changing state', () => {
    const m = F1();
    expect(() => pushFace(m, 'A', 'east', NaN, G)).toThrow(RangeError);
    expect(() => pushFace(m, 'A', 'east', 1, 0)).toThrow(RangeError);
    expect(() => pushFace(m, 'nope', 'east', 1, G)).toThrow(RangeError);
    expect(() => pushFace(m, 'constructor', 'east', 1, G)).toThrow(RangeError);
    expect(() => pushFace(m, 'A', 'sideways' as never, 1, G)).toThrow(RangeError);
    expect(() => setRoomProps(m, 'A', { width: -1 })).toThrow(RangeError);
    expect(() => setRoomProps(m, 'A', { bogus: 1 } as never)).toThrow();
    expect(() => moveRooms(m, ['A'], { x: NaN })).toThrow(RangeError);
  });
  it('returned models share no mutable state with inputs', () => {
    const m = F1();
    const d = setRoomProps(m, 'A', { height: 5 });
    expect(room(d, 'B')).toBe(room(m, 'B'));
    expect(room(m, 'A').height).toBe(3);
  });
});

describe('AC7 scripted surfaces', () => {
  it('F1 move B', () => {
    const m = moveRooms(F1(), ['B'], { x: 1 });
    for (const id of ['A:east', 'B:west']) {
      expect(surf(m, id).partners).toEqual([]);
      expect(surf(m, id).type.effective).toBe('externalWall');
      expect(surf(m, id).boundary).toEqual(surf(F1(), 'A:south').boundary);
    }
    ok(m);
  });
  it('P1 push A north: overlap 1-4, area 9, both sides', () => {
    const m = pushFace(P1(), 'A', 'north', 1, G);
    const a = surf(m, 'A:east');
    const b = surf(m, 'B:west');
    expect(a.partners).toHaveLength(1);
    expect(a.partners[0]!.area).toBeCloseTo(9, 9);
    expect(b.partners[0]!.area).toBeCloseTo(9, 9);
    ok(m);
  });
  it('R3 delete B', () => {
    const m = deleteRooms(R3(), ['B']);
    for (const id of ['A:east', 'C:west']) {
      expect(surf(m, id).type.effective).toBe('externalWall');
      expect(surf(m, id).partners).toEqual([]);
    }
    ok(m);
  });
  it('F1 duplicate B at x+4', () => {
    const base = F1();
    const copies = duplicateRooms([room(base, 'B')], { x: 4 }, { newId: () => 'B2' });
    const m = addRoom(base, copies[0]!);
    expect(surf(m, 'B:east').partners.map((p) => p.surfaceId)).toEqual(['B2:west']);
    ok(m);
  });
  it('ST1 base changes', () => {
    const m = setRoomProps(ST1(), 'U', { base: 3.5 });
    expect(surf(m, 'A:top').type.effective).toBe('roof');
    expect(surf(m, 'U:bottom').type.effective).not.toBe('ceiling');
    expect(surf(m, 'U:bottom').partners).toEqual([]);
    ok(m);
    const m2 = setRoomProps(ST1(), 'A', { base: 1 });
    expect(surf(m2, 'A:bottom').partners).toEqual([]);
    ok(m2);
  });
});

describe('AC8/9 seeded random ops, independent generator', () => {
  function prng(seed: number) {
    let s = seed >>> 0;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const FACES = ['east', 'west', 'north', 'south', 'top', 'bottom'] as const;
  for (const [name, start] of [
    ['R3', R3],
    ['ST1', ST1],
  ] as const) {
    it(`150 sequences x 25 ops from ${name}, undo/redo restores`, () => {
      for (let seed = 1; seed <= 150; seed++) {
        const rnd = prng(seed * 7919);
        const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
        const history: Model[] = [start()];
        let m = start();
        let ctr = 0;
        for (let i = 0; i < 25; i++) {
          const ids = m.rooms.map((r) => r.id);
          const op = Math.floor(rnd() * 6);
          const id = pick(ids.length ? ids : ['none']);
          const step = Math.floor(rnd() * 7) - 3;
          try {
            if (op === 0) m = pushFace(m, id, pick(FACES), step, G);
            else if (op === 1) m = moveRooms(m, [id], { x: step, y: Math.floor(rnd() * 5) - 2 });
            else if (op === 2 && ids.length) {
              const cs = duplicateRooms(
                [room(m, id)],
                { x: step, z: step },
                { newId: () => `d${seed}_${ctr++}` },
              );
              m = addRoom(m, cs[0]!);
            } else if (op === 3 && ids.length > 1) m = deleteRooms(m, [id]);
            else if (op === 4 && ids.length)
              m = setRoomProps(m, id, { base: step, width: 1 + (step + 3) }, G);
            else if (op === 5)
              m = addRoom(m, rm(`n${seed}_${ctr++}`, step, step, 1 + (step + 3), 2));
          } catch (e) {
            throw new Error(`seed ${seed} step ${i} op ${op}: ${(e as Error).message}`, {
              cause: e,
            });
          }
          const issues = checkSurfaceInvariants(m);
          if (issues.length)
            throw new Error(`seed ${seed} step ${i} op ${op}: ${issues.join('|')}`);
          expect(deriveSurfaces(m)).toEqual(deriveSurfaces(structuredClone(m)));
          history.push(m);
        }
        // undo/redo walk: surfaces at each snapshot equal the recorded ones
        const recorded = history.map((h) => structuredClone(deriveSurfaces(h)));
        for (let i = history.length - 1; i >= 0; i--) {
          expect(deriveSurfaces(history[i]!)).toEqual(recorded[i]);
          expect(checkSurfaceInvariants(history[i]!)).toEqual([]);
        }
        for (let i = 0; i < history.length; i++) {
          expect(deriveSurfaces(history[i]!)).toEqual(recorded[i]);
        }
      }
    }, 120_000);
  }
  it('float drift: 1000 nudges out and back are exact', () => {
    let m = mk(rm('A', 0, 0, 4, 3));
    for (let i = 0; i < 1000; i++) m = moveRooms(m, ['A'], { x: 0.3048 });
    for (let i = 0; i < 1000; i++) m = moveRooms(m, ['A'], { x: -0.3048 });
    expect(room(m, 'A').x).toBe(0);
    let p = mk(rm('A', 0, 0, 4, 3));
    for (let i = 0; i < 1000; i++) p = pushFace(p, 'A', 'east', 0.3048, 0.3048);
    for (let i = 0; i < 1000; i++) p = pushFace(p, 'A', 'east', -0.3048, 0.3048);
    expect(room(p, 'A').width).toBe(4);
  });
});

describe('AC10 site', () => {
  it('normalizeNorthAngle', () => {
    expect(normalizeNorthAngle(-30)).toBe(330);
    expect(normalizeNorthAngle(360)).toBe(0);
    expect(normalizeNorthAngle(400)).toBe(40);
    expect(Object.is(normalizeNorthAngle(-0), 0)).toBe(true);
  });
  const base = { name: null, latitude: null, longitude: null, timeZone: null, elevation: null };
  it('accepts nulls and range ends', () => {
    expect(validateSite(base).ok).toBe(true);
    for (const s of [
      { latitude: -90 },
      { latitude: 90 },
      { longitude: -180 },
      { longitude: 180 },
      { timeZone: -12 },
      { timeZone: 14 },
      { elevation: -300 },
      { name: 'x'.repeat(100) },
    ]) {
      expect(validateSite({ ...base, ...s }).ok).toBe(true);
    }
  });
  it('rejects, naming field and range', () => {
    const bad: [Record<string, unknown>, RegExp][] = [
      [{ latitude: 90.5 }, /latitude/i],
      [{ longitude: -181 }, /longitude/i],
      [{ timeZone: 14.5 }, /time ?zone/i],
      [{ elevation: 8900 }, /elevation/i],
      [{ name: 5 }, /name/i],
      [{ name: 'x'.repeat(101) }, /name/i],
      [{ latitude: NaN }, /latitude/i],
    ];
    for (const [patch, re] of bad) {
      const r = validateSite({ ...base, ...patch });
      expect(r.ok, JSON.stringify(patch)).toBe(false);
      if (!r.ok) expect(r.errors.join(' ')).toMatch(re);
    }
  });
  it('setSiteSettings', () => {
    const m = F1();
    expect(setSiteSettings(m, { site: { latitude: null } })).toBe(m);
    const n = setSiteSettings(m, { northAngle: -30, site: { latitude: 41.5 } });
    expect(n.northAngle).toBe(330);
    expect(n.site.latitude).toBe(41.5);
    expect(n.rooms).toBe(m.rooms);
    expect(() => setSiteSettings(m, { site: { latitude: 91 } })).toThrow(RangeError);
    expect(() => setSiteSettings(m, { northAngle: NaN })).toThrow(RangeError);
    // validate before change: partly-bad patch leaves everything unchanged
    expect(() => setSiteSettings(m, { northAngle: 10, site: { longitude: 500 } })).toThrow();
    expect(m.northAngle).toBe(0);
  });
});
