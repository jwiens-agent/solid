import { describe, expect, it } from 'vitest';
import { checkSurfaceInvariants } from './invariants';
import { deriveSurfaces, surfaceId } from './surfaces';
import type { Surface } from './surfaces';
import { box, fixtures, modelOf } from './testFixtures';
import type { Model, Vec3 } from './types';

const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

function surf(model: Model, id: string): Surface {
  const s = deriveSurfaces(model).get(id);
  if (!s) throw new Error(`no surface ${id}`);
  return s;
}

function partnerIds(model: Model, id: string): string[] {
  return surf(model, id).partners.map((p) => p.surfaceId);
}

describe('invariants hold on every fixture', () => {
  for (const [name, make] of Object.entries(fixtures)) {
    it(name, () => {
      expect(checkSurfaceInvariants(make())).toEqual([]);
    });
  }
});

describe('S1 single room (criterion 1, 6)', () => {
  const m = fixtures.S1();
  it('has a ground floor, four external walls and a roof, all without partners', () => {
    const set = deriveSurfaces(m);
    expect(set.all.map((s) => s.id)).toEqual(
      ['bottom', 'top', 'north', 'south', 'east', 'west'].map((f) => `A:${f}`),
    );
    expect(surf(m, 'A:bottom')).toMatchObject({
      type: { auto: 'floor', effective: 'floor', overridden: false },
      boundary: 'ground',
    });
    expect(surf(m, 'A:top').type.effective).toBe('roof');
    for (const f of ['north', 'south', 'east', 'west']) {
      expect(surf(m, `A:${f}`).type.effective).toBe('externalWall');
    }
    for (const s of set.all) {
      expect(s.partners).toEqual([]);
      if (s.face !== 'bottom') expect(s.boundary).toBe('outdoors');
    }
  });
  it('south wall equals the EnergyPlus I/O Reference example (A=4, H=3)', () => {
    expect(surf(m, 'A:south').vertices).toEqual([v(0, 0, 3), v(0, 0, 0), v(4, 0, 0), v(4, 0, 3)]);
    expect(surf(m, 'A:south').area).toBe(12);
  });
});

describe('F1 full wall', () => {
  const m = fixtures.F1();
  it('links both walls, full, area 9, with reversed overlaps', () => {
    const a = surf(m, 'A:east');
    const b = surf(m, 'B:west');
    expect(a.partners).toHaveLength(1);
    expect(a.partners[0]!).toMatchObject({
      surfaceId: 'B:west',
      roomId: 'B',
      face: 'west',
      area: 9,
      full: true,
    });
    expect(b.partners[0]!).toMatchObject({ surfaceId: 'A:east', area: 9, full: true });
    expect(a.partners[0]!.overlap).toEqual([v(4, 0, 3), v(4, 0, 0), v(4, 3, 0), v(4, 3, 3)]);
    expect(b.partners[0]!.overlap).toEqual([v(4, 3, 3), v(4, 3, 0), v(4, 0, 0), v(4, 0, 3)]);
    expect(a.type.effective).toBe('internalWall');
    expect(b.type.effective).toBe('internalWall');
    expect(a.boundary).toBe('surface');
    expect(b.boundary).toBe('surface');
  });
  it('leaves the other walls external', () => {
    expect(surf(m, 'A:west').type.effective).toBe('externalWall');
    expect(surf(m, 'B:east').boundary).toBe('outdoors');
  });
});

describe('P1 / P2 partial overlaps', () => {
  it('P1: partial in plan', () => {
    const m = fixtures.P1();
    const a = surf(m, 'A:east');
    const b = surf(m, 'B:west');
    expect(a.area).toBe(9);
    expect(b.area).toBe(12);
    expect(a.partners[0]!).toMatchObject({ area: 6, full: false });
    expect(b.partners[0]!).toMatchObject({ area: 6, full: false });
    expect(a.partners[0]!.overlap).toEqual([v(4, 1, 3), v(4, 1, 0), v(4, 3, 0), v(4, 3, 3)]);
    expect(a.type.effective).toBe('internalWall');
    expect(b.type.effective).toBe('internalWall');
    expect(a.boundary).toBe('surface');
  });
  it('P2: partial in height, raised bottom is outdoors', () => {
    const m = fixtures.P2();
    expect(surf(m, 'A:east').partners[0]!).toMatchObject({ area: 6, full: false });
    expect(surf(m, 'B:west').partners[0]!).toMatchObject({ area: 6, full: false });
    expect(surf(m, 'A:east').partners[0]!.overlap).toEqual([
      v(4, 0, 3),
      v(4, 0, 1),
      v(4, 3, 1),
      v(4, 3, 3),
    ]);
    expect(surf(m, 'B:bottom').boundary).toBe('outdoors');
    expect(surf(m, 'B:bottom').type.effective).toBe('floor');
  });
});

describe('C1-C3 corner, tolerance, gap, same facing', () => {
  it('C1: corner-only contact gives no partners', () => {
    const m = fixtures.C1();
    for (const s of deriveSurfaces(m).all) expect(s.partners).toEqual([]);
    for (const id of ['A:east', 'A:north', 'B:west', 'B:south']) {
      expect(surf(m, id).type.effective).toBe('externalWall');
      expect(surf(m, id).boundary).toBe('outdoors');
    }
  });
  it('C2: 0.4 mm overlap is no partner, 1 mm is', () => {
    expect(partnerIds(fixtures.C2a(), 'A:east')).toEqual([]);
    const m = fixtures.C2b();
    expect(partnerIds(m, 'A:east')).toEqual(['B:west']);
    expect(surf(m, 'A:east').partners[0]!.area).toBe(0.003);
  });
  it('C2: exactly 0.5 mm overlap is no partner (rounded comparison, no float drift)', () => {
    const m = modelOf(box(0, 0, 4, 3, 0, 3, 'A'), box(4, 2.9995, 4, 3, 0, 3, 'B'));
    expect(partnerIds(m, 'A:east')).toEqual([]);
  });
  it('C3: a 1 cm gap is no partner; planes 0.5 mm apart still are', () => {
    expect(partnerIds(fixtures.C3gap(), 'A:east')).toEqual([]);
    const near = modelOf(box(0, 0, 4, 3, 0, 3, 'A'), box(4.0005, 0, 4, 3, 0, 3, 'B'));
    expect(partnerIds(near, 'A:east')).toEqual(['B:west']);
    const far = modelOf(box(0, 0, 4, 3, 0, 3, 'A'), box(4.001, 0, 4, 3, 0, 3, 'B'));
    expect(partnerIds(far, 'A:east')).toEqual([]);
  });
  it('C3: coplanar faces with the same facing are not partners', () => {
    const m = fixtures.C3inside();
    expect(partnerIds(m, 'A:east')).toEqual([]);
    expect(partnerIds(m, 'B:east')).toEqual([]);
    expect(partnerIds(m, 'B:west')).toEqual([]);
    expect(surf(m, 'A:east').type.effective).toBe('externalWall');
  });
});

describe('R3 and T2', () => {
  it('R3: three in a row', () => {
    const m = fixtures.R3();
    expect(partnerIds(m, 'A:east')).toEqual(['B:west']);
    expect(partnerIds(m, 'B:west')).toEqual(['A:east']);
    expect(partnerIds(m, 'B:east')).toEqual(['C:west']);
    expect(partnerIds(m, 'C:west')).toEqual(['B:east']);
    for (const id of ['A:east', 'B:west', 'B:east', 'C:west']) {
      expect(surf(m, id).partners[0]!.full).toBe(true);
      expect(surf(m, id).type.effective).toBe('internalWall');
    }
    for (const id of ['A:west', 'C:east', 'A:north', 'B:south', 'C:north']) {
      expect(surf(m, id).boundary).toBe('outdoors');
      expect(surf(m, id).type.effective).toBe('externalWall');
    }
  });
  it('T2: two partners on one wall', () => {
    const m = fixtures.T2();
    const l = surf(m, 'L:east');
    expect(l.partners.map((p) => p.surfaceId)).toEqual(['R1:west', 'R2:west']);
    expect(l.partners.map((p) => p.area)).toEqual([9, 9]);
    expect(l.partners.map((p) => p.full)).toEqual([false, false]);
    expect(l.partners[0]!.overlap).toEqual([v(4, 0, 3), v(4, 0, 0), v(4, 3, 0), v(4, 3, 3)]);
    expect(l.partners[1]!.overlap).toEqual([v(4, 3, 3), v(4, 3, 0), v(4, 6, 0), v(4, 6, 3)]);
    expect(surf(m, 'R1:west').partners[0]!).toMatchObject({
      surfaceId: 'L:east',
      full: true,
      area: 9,
    });
    expect(surf(m, 'R2:west').partners[0]!).toMatchObject({
      surfaceId: 'L:east',
      full: true,
      area: 9,
    });
    const n = surf(m, 'R1:north').partners[0]!;
    expect(n).toMatchObject({ surfaceId: 'R2:south', full: true, area: 12 });
    expect(surf(m, 'R2:south').partners[0]!).toMatchObject({
      surfaceId: 'R1:north',
      full: true,
      area: 12,
    });
  });
});

describe('stacked rooms ST1-ST4', () => {
  it('ST1: full floor/ceiling', () => {
    const m = fixtures.ST1();
    const top = surf(m, 'A:top');
    const bot = surf(m, 'U:bottom');
    expect(top.partners[0]!).toMatchObject({ surfaceId: 'U:bottom', area: 12, full: true });
    expect(bot.partners[0]!).toMatchObject({ surfaceId: 'A:top', area: 12, full: true });
    expect(top.partners[0]!.overlap).toEqual([v(0, 3, 3), v(0, 0, 3), v(4, 0, 3), v(4, 3, 3)]);
    expect(bot.partners[0]!.overlap).toEqual([v(0, 3, 3), v(4, 3, 3), v(4, 0, 3), v(0, 0, 3)]);
    expect(top.type.effective).toBe('ceiling');
    expect(bot.type.effective).toBe('floor');
    expect(top.boundary).toBe('surface');
    expect(bot.boundary).toBe('surface');
    expect(surf(m, 'A:bottom').boundary).toBe('ground');
    expect(surf(m, 'U:top')).toMatchObject({ boundary: 'outdoors', type: { effective: 'roof' } });
  });
  it('ST2: partial', () => {
    const m = fixtures.ST2();
    const top = surf(m, 'A:top');
    const bot = surf(m, 'U:bottom');
    expect(top.partners[0]!).toMatchObject({ area: 4, full: false });
    expect(bot.partners[0]!).toMatchObject({ area: 4, full: false });
    expect(top.partners[0]!.overlap).toEqual([v(2, 3, 3), v(2, 1, 3), v(4, 1, 3), v(4, 3, 3)]);
    expect(bot.partners[0]!.overlap).toEqual([v(2, 3, 3), v(4, 3, 3), v(4, 1, 3), v(2, 1, 3)]);
    expect(top.boundary).toBe('surface');
    expect(bot.boundary).toBe('surface');
  });
  it('ST3: one over two', () => {
    const m = fixtures.ST3();
    const u = surf(m, 'U:bottom');
    expect(u.partners.map((p) => p.surfaceId)).toEqual(['A:top', 'B:top']);
    expect(u.partners.map((p) => p.area)).toEqual([12, 12]);
    expect(u.partners.map((p) => p.full)).toEqual([false, false]);
    expect(surf(m, 'A:top').partners[0]!.full).toBe(true);
    expect(surf(m, 'B:top').partners[0]!.full).toBe(true);
  });
  it('ST4: gap, raised and below grade', () => {
    const gap = fixtures.ST4gap();
    expect(surf(gap, 'A:top')).toMatchObject({ boundary: 'outdoors', type: { effective: 'roof' } });
    expect(surf(gap, 'U:bottom').boundary).toBe('outdoors');
    expect(surf(fixtures.ST4raised(), 'A:bottom').boundary).toBe('outdoors');
    expect(surf(fixtures.ST4below(), 'A:bottom').boundary).toBe('ground');
  });
  it('base within EPS of zero is still ground', () => {
    const m = modelOf(box(0, 0, 4, 3, 0.0004, 3, 'A'));
    expect(surf(m, 'A:bottom').boundary).toBe('ground');
  });
});

describe('overrides (criterion 4)', () => {
  const withOverride = (overrides: Parameters<typeof box>[7]) =>
    modelOf(box(0, 0, 4, 3, 0, 3, 'A', overrides), box(4, 0, 4, 3, 0, 3, 'B'));

  it('wins over the automatic type and is reported', () => {
    const m = withOverride({ east: 'externalWall', top: 'ceiling' });
    expect(surf(m, 'A:east').type).toEqual({
      auto: 'internalWall',
      effective: 'externalWall',
      overridden: true,
    });
    expect(surf(m, 'A:top').type).toEqual({ auto: 'roof', effective: 'ceiling', overridden: true });
    expect(surf(m, 'A:west').type.overridden).toBe(false);
  });
  it('never changes boundary or partners', () => {
    const plain = fixtures.F1();
    const m = withOverride({ east: 'externalWall', north: 'internalWall' });
    expect(surf(m, 'A:east').boundary).toBe('surface');
    expect(surf(m, 'A:east').partners).toEqual(surf(plain, 'A:east').partners);
    expect(surf(m, 'A:north')).toMatchObject({ boundary: 'outdoors', partners: [] });
    expect(surf(m, 'A:north').type.effective).toBe('internalWall');
  });
  it('sticks to the face key when the room changes size, and clears back to auto', () => {
    const base = box(0, 0, 4, 3, 0, 3, 'A', { east: 'internalWall' });
    const resized = Object.freeze({ ...base, width: 6, depth: 5 });
    expect(surf(modelOf(resized), 'A:east').type).toEqual({
      auto: 'externalWall',
      effective: 'internalWall',
      overridden: true,
    });
    const cleared = Object.freeze({ ...resized, typeOverrides: Object.freeze({}) });
    expect(surf(modelOf(cleared), 'A:east').type).toEqual({
      auto: 'externalWall',
      effective: 'externalWall',
      overridden: false,
    });
  });
  it('ignores inherited keys and invalid override values', () => {
    const base = box(0, 0, 4, 3, 0, 3, 'A');
    const hostile = Object.freeze({
      ...base,
      typeOverrides: Object.freeze({ east: 'bogus' }) as never,
    });
    expect(surf(modelOf(hostile), 'A:east').type.overridden).toBe(false);
    const proto = Object.freeze({
      ...base,
      typeOverrides: Object.freeze(Object.create({ east: 'roof' })),
    });
    expect(surf(modelOf(proto), 'A:east').type.overridden).toBe(false);
  });
});

describe('memoization and immutability (criterion 9)', () => {
  it('returns the same object for the same rooms array', () => {
    const m = fixtures.F1();
    expect(deriveSurfaces(m)).toBe(deriveSurfaces(m));
  });
  it('is shared across models that differ only in northAngle or site', () => {
    const m = fixtures.F1();
    const north = { ...m, northAngle: 30 };
    const site = { ...m, site: { ...m.site, latitude: 45 } };
    expect(deriveSurfaces(north)).toBe(deriveSurfaces(m));
    expect(deriveSurfaces(site)).toBe(deriveSurfaces(m));
  });
  it('recomputes for a new rooms array', () => {
    const m = fixtures.F1();
    const other = { ...m, rooms: [...m.rooms] };
    expect(deriveSurfaces(other)).not.toBe(deriveSurfaces(m));
    expect(deriveSurfaces(other)).toEqual(deriveSurfaces(m));
  });
  it('equals a fresh computation on a structured clone', () => {
    const m = fixtures.ST3();
    expect(deriveSurfaces(structuredClone(m))).toEqual(deriveSurfaces(m));
  });
  it('does not modify its input and returns frozen output', () => {
    const m = fixtures.T2();
    const before = JSON.stringify(m);
    const set = deriveSurfaces(m);
    expect(JSON.stringify(m)).toBe(before);
    expect(Object.isFrozen(set)).toBe(true);
    expect(Object.isFrozen(set.all)).toBe(true);
    expect(Object.isFrozen(set.all[0]!.vertices[0])).toBe(true);
    expect(Object.isFrozen(set.all[0]!.partners)).toBe(true);
    expect(() => {
      (set.all[0]!.vertices[0] as Vec3).x = 99;
    }).toThrow();
  });
  it('get and ofRoom use own keys only', () => {
    const set = deriveSurfaces(fixtures.F1());
    expect(set.get('constructor')).toBeUndefined();
    expect(set.get('__proto__')).toBeUndefined();
    expect(set.get('A:east')?.id).toBe('A:east');
    expect(set.ofRoom('toString')).toEqual([]);
    expect(set.ofRoom('A')).toHaveLength(6);
    expect(set.ofRoom('nope')).toEqual([]);
  });
  it('works with an empty model and room ids that are inherited property names', () => {
    expect(deriveSurfaces(modelOf()).all).toEqual([]);
    const m = modelOf(box(0, 0, 2, 2, 0, 3, 'constructor'), box(2, 0, 2, 2, 0, 3, '__proto__'));
    expect(checkSurfaceInvariants(m)).toEqual([]);
    expect(deriveSurfaces(m).ofRoom('constructor')).toHaveLength(6);
    expect(partnerIds(m, surfaceId('constructor', 'east'))).toEqual(['__proto__:west']);
  });
});

describe('float drift', () => {
  it('stays consistent after a long sequence of 0.3048 m nudges', () => {
    // Walls of B are nudged in 1 ft steps and rounded to 1e-6 like the operations do.
    let x = 4.2672; // 14 ft
    const round = (n: number) => Math.round(n * 1e6) / 1e6;
    for (let i = 0; i < 200; i++) x = round(x + 0.3048);
    for (let i = 0; i < 200; i++) x = round(x - 0.3048);
    expect(x).toBe(4.2672);
    const m = modelOf(box(0, 0, 4.2672, 3, 0, 3, 'A'), box(x, 0, 4, 3, 0, 3, 'B'));
    expect(partnerIds(m, 'A:east')).toEqual(['B:west']);
    expect(checkSurfaceInvariants(m)).toEqual([]);
  });
  it('treats unrounded float sums as the same plane', () => {
    const w = 0.1 + 0.2; // 0.30000000000000004
    const m = modelOf(box(0, 0, w, 1, 0, 1, 'A'), box(0.3, 0, 1, 1, 0, 1, 'B'));
    expect(partnerIds(m, 'A:east')).toEqual(['B:west']);
    expect(surf(m, 'A:east').partners[0]!.full).toBe(true);
  });
});

describe('performance (criterion 10)', () => {
  it('derives 50 rooms (5 x 5 x 2, all adjacent) quickly', () => {
    const rooms = [];
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) rooms.push(box(i * 4, j * 3, 4, 3, k * 3, 3, `r${i}${j}${k}`));
    const m = modelOf(...rooms);
    const t0 = performance.now();
    const set = deriveSurfaces(m);
    const ms = performance.now() - t0;
    console.log(`deriveSurfaces(50 rooms): ${ms.toFixed(2)} ms`);
    expect(set.all).toHaveLength(300);
    expect(ms).toBeLessThan(50);
    expect(checkSurfaceInvariants(m)).toEqual([]);
    // 5x5x2 grid: 4*5*2*2 walls in x/y + 25 floor/ceiling pairs
    const linked = set.all.filter((s) => s.boundary === 'surface').length;
    expect(linked).toBe(2 * (4 * 5 * 2 + 5 * 4 * 2 + 25));
  });
});
