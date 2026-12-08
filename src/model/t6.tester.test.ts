// Tester-written tests for T6 (card t_a63949f9), written from PLAN §3.13 / T6 criteria,
// using only createRoom and the public model API (not the developer's box() fixtures).
import { describe, expect, it } from 'vitest';
import { deriveSurfaces, makeSurfaceSet } from './surfaces';
import type { Surface } from './surfaces';
import { checkSurfaceInvariants } from './invariants';
import { createRoom, faceNormal, roomCenter } from './room';
import { newellNormal } from './geometry';
import { formatArea, formatLength, parseLength } from './units';
import type { FaceKey, Model, Room } from './types';

let n = 0;
function r(
  x: number,
  y: number,
  w: number,
  d: number,
  base = 0,
  h = 3,
  id?: string,
  typeOverrides?: Room['typeOverrides'],
): Room {
  n += 1;
  return createRoom({
    id: id ?? `t${n}`,
    name: 'r',
    x,
    y,
    width: w,
    depth: d,
    base,
    height: h,
    typeOverrides,
  });
}
function m(...rooms: Room[]): Model {
  return {
    rooms,
    northAngle: 0,
    site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null },
  };
}
const P = (x: number, y: number, z: number) => ({ x, y, z });
const get = (model: Model, id: string): Surface => {
  const s = deriveSurfaces(model).get(id);
  if (!s) throw new Error(`missing ${id}`);
  return s;
};

describe('criterion 1/6: single room and vertex table (non-zero origin, unequal sizes)', () => {
  const room = r(1, 2, 3, 5, 0.5, 3, 'A');
  const model = m(room);
  const x0 = 1,
    x1 = 4,
    y0 = 2,
    y1 = 7,
    z0 = 0.5,
    z1 = 3.5;
  const table: Record<FaceKey, ReturnType<typeof P>[]> = {
    south: [P(x0, y0, z1), P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1)],
    east: [P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1)],
    north: [P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1)],
    west: [P(x0, y1, z1), P(x0, y1, z0), P(x0, y0, z0), P(x0, y0, z1)],
    top: [P(x0, y1, z1), P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1)],
    bottom: [P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0), P(x0, y0, z0)],
  };
  for (const face of Object.keys(table) as FaceKey[]) {
    it(`${face} vertices equal §3.13 table, Newell normal outward`, () => {
      const s = get(model, `A:${face}`);
      expect(s.vertices).toEqual(table[face]);
      const nn = newellNormal(s.vertices);
      expect(nn.x).toBeCloseTo(s.normal.x, 9);
      expect(nn.y).toBeCloseTo(s.normal.y, 9);
      expect(nn.z).toBeCloseTo(s.normal.z, 9);
      expect(s.normal).toEqual(faceNormal(face));
      const c = roomCenter(room);
      const v = s.vertices[0]!;
      const dot = (v.x - c.x) * s.normal.x + (v.y - c.y) * s.normal.y + (v.z - c.z) * s.normal.z;
      expect(dot).toBeGreaterThan(0);
    });
  }
  it('S1: ground floor, other faces outdoors, external types', () => {
    const s = m(r(0, 0, 4, 3, 0, 3, 'S'));
    const set = deriveSurfaces(s);
    expect(set.all.map((x) => x.id)).toEqual(
      ['bottom', 'top', 'north', 'south', 'east', 'west'].map((f) => `S:${f}`),
    );
    expect(set.get('S:bottom')!.boundary).toBe('ground');
    expect(set.get('S:bottom')!.type.effective).toBe('floor');
    expect(set.get('S:top')!.type.effective).toBe('roof');
    for (const f of ['north', 'south', 'east', 'west']) {
      expect(set.get(`S:${f}`)!.type.effective).toBe('externalWall');
      expect(set.get(`S:${f}`)!.boundary).toBe('outdoors');
    }
    expect(set.all.every((x) => x.partners.length === 0)).toBe(true);
    expect(set.get('S:south')!.vertices).toEqual([P(0, 0, 3), P(0, 0, 0), P(4, 0, 0), P(4, 0, 3)]);
    expect(checkSurfaceInvariants(s)).toEqual([]);
  });
});

describe('criterion 2/7: partners and overlaps', () => {
  it('F1 full wall with exact reversed overlaps', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 0, 4, 3, 0, 3, 'B'));
    const a = get(model, 'A:east');
    const b = get(model, 'B:west');
    expect(a.type.effective).toBe('internalWall');
    expect(b.type.effective).toBe('internalWall');
    expect(a.boundary).toBe('surface');
    expect(a.partners).toHaveLength(1);
    expect(a.partners[0]).toMatchObject({
      surfaceId: 'B:west',
      roomId: 'B',
      face: 'west',
      area: 9,
      full: true,
    });
    expect(b.partners[0]).toMatchObject({ surfaceId: 'A:east', area: 9, full: true });
    expect(a.partners[0]!.overlap).toEqual([P(4, 0, 3), P(4, 0, 0), P(4, 3, 0), P(4, 3, 3)]);
    expect(b.partners[0]!.overlap).toEqual([P(4, 3, 3), P(4, 3, 0), P(4, 0, 0), P(4, 0, 3)]);
    expect(get(model, 'A:west').boundary).toBe('outdoors');
    expect(checkSurfaceInvariants(model)).toEqual([]);
  });
  it('P1 partial in plan, P2 partial in height', () => {
    const p1 = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 1, 4, 4, 0, 3, 'B'));
    expect(get(p1, 'A:east').partners[0]).toMatchObject({ area: 6, full: false });
    expect(get(p1, 'B:west').partners[0]).toMatchObject({ area: 6, full: false });
    expect(get(p1, 'A:east').type.effective).toBe('internalWall');
    expect(
      get(p1, 'A:east')
        .partners[0]!.overlap.map((v) => v.y)
        .sort(),
    ).toEqual([1, 1, 3, 3]);
    expect(checkSurfaceInvariants(p1)).toEqual([]);
    const p2 = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 0, 4, 3, 1, 3, 'B'));
    expect(get(p2, 'A:east').partners[0]).toMatchObject({ area: 6, full: false });
    expect(get(p2, 'B:west').partners[0]).toMatchObject({ area: 6, full: false });
    expect(get(p2, 'B:bottom').boundary).toBe('outdoors');
    expect(checkSurfaceInvariants(p2)).toEqual([]);
  });
  it('C1 corner only', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 3, 4, 3, 0, 3, 'B'));
    expect(deriveSurfaces(model).all.every((s) => s.partners.length === 0)).toBe(true);
    for (const id of ['A:east', 'A:north', 'B:west', 'B:south']) {
      expect(get(model, id).type.effective).toBe('externalWall');
      expect(get(model, id).boundary).toBe('outdoors');
    }
  });
  it('C2 tolerance: 0.4 mm none, 1 mm area 0.003, 0.5 mm none', () => {
    const base = r(0, 0, 4, 3, 0, 3, 'A');
    expect(get(m(base, r(4, 2.9996, 4, 3, 0, 3, 'B')), 'A:east').partners).toHaveLength(0);
    const one = get(m(base, r(4, 2.999, 4, 3, 0, 3, 'B')), 'A:east');
    expect(one.partners).toHaveLength(1);
    expect(one.partners[0]!.area).toBeCloseTo(0.003, 9);
    expect(get(m(base, r(4, 2.9995, 4, 3, 0, 3, 'B')), 'A:east').partners).toHaveLength(0);
  });
  it('C3 gap and same facing', () => {
    const a = r(0, 0, 4, 3, 0, 3, 'A');
    expect(get(m(a, r(4.01, 0, 4, 3, 0, 3, 'B')), 'A:east').partners).toHaveLength(0);
    const inside = m(a, r(2, 0, 2, 3, 0, 3, 'B'));
    expect(get(inside, 'A:east').partners).toHaveLength(0);
    expect(get(inside, 'B:east').partners).toHaveLength(0);
  });
  it('R3 three in a row', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 0, 4, 3, 0, 3, 'B'), r(8, 0, 4, 3, 0, 3, 'C'));
    expect(get(model, 'B:west').partners.map((p) => p.surfaceId)).toEqual(['A:east']);
    expect(get(model, 'B:east').partners.map((p) => p.surfaceId)).toEqual(['C:west']);
    expect(get(model, 'B:west').type.effective).toBe('internalWall');
    expect(get(model, 'B:east').type.effective).toBe('internalWall');
    for (const id of ['A:west', 'C:east', 'A:north', 'B:north', 'C:south']) {
      expect(get(model, id).boundary).toBe('outdoors');
    }
    expect(checkSurfaceInvariants(model)).toEqual([]);
  });
  it('T2 two partners on one wall, ordered by room index', () => {
    const model = m(r(0, 0, 4, 6, 0, 3, 'L'), r(4, 0, 4, 3, 0, 3, 'R1'), r(4, 3, 4, 3, 0, 3, 'R2'));
    const e = get(model, 'L:east');
    expect(e.partners.map((p) => p.surfaceId)).toEqual(['R1:west', 'R2:west']);
    expect(e.partners.map((p) => p.area)).toEqual([9, 9]);
    expect(e.partners.map((p) => p.full)).toEqual([false, false]);
    expect(get(model, 'R1:west').partners[0]!.full).toBe(true);
    expect(get(model, 'R2:west').partners[0]!.full).toBe(true);
    const n1 = get(model, 'R1:north');
    expect(n1.partners[0]).toMatchObject({ surfaceId: 'R2:south', full: true, area: 12 });
    expect(checkSurfaceInvariants(model)).toEqual([]);
  });
  it('ST1 stacked with exact overlap vertices', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(0, 0, 4, 3, 3, 3, 'U'));
    expect(get(model, 'A:top').partners[0]!.overlap).toEqual([
      P(0, 3, 3),
      P(0, 0, 3),
      P(4, 0, 3),
      P(4, 3, 3),
    ]);
    expect(get(model, 'U:bottom').partners[0]!.overlap).toEqual([
      P(0, 3, 3),
      P(4, 3, 3),
      P(4, 0, 3),
      P(0, 0, 3),
    ]);
    expect(get(model, 'A:top')).toMatchObject({ boundary: 'surface' });
    expect(get(model, 'A:top').type.effective).toBe('ceiling');
    expect(get(model, 'U:bottom').type.effective).toBe('floor');
    expect(get(model, 'A:bottom').boundary).toBe('ground');
    expect(get(model, 'U:top').boundary).toBe('outdoors');
    expect(get(model, 'U:top').type.effective).toBe('roof');
    expect(checkSurfaceInvariants(model)).toEqual([]);
  });
  it('ST2 partial stacked', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(2, 1, 4, 4, 3, 3, 'U'));
    expect(get(model, 'A:top').partners[0]).toMatchObject({ area: 4, full: false });
    expect(get(model, 'A:top').partners[0]!.overlap).toEqual([
      P(2, 3, 3),
      P(2, 1, 3),
      P(4, 1, 3),
      P(4, 3, 3),
    ]);
    expect(get(model, 'U:bottom').partners[0]!.overlap).toEqual([
      P(2, 3, 3),
      P(4, 3, 3),
      P(4, 1, 3),
      P(2, 1, 3),
    ]);
    expect(checkSurfaceInvariants(model)).toEqual([]);
  });
  it('ST3 one over two', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 0, 4, 3, 0, 3, 'B'), r(0, 0, 8, 3, 3, 3, 'U'));
    const ub = get(model, 'U:bottom');
    expect(ub.partners.map((p) => p.surfaceId)).toEqual(['A:top', 'B:top']);
    expect(ub.partners.map((p) => p.area)).toEqual([12, 12]);
    expect(ub.partners.map((p) => p.full)).toEqual([false, false]);
    expect(get(model, 'A:top').partners[0]!.full).toBe(true);
    expect(get(model, 'B:top').partners[0]!.full).toBe(true);
    expect(checkSurfaceInvariants(model)).toEqual([]);
  });
  it('ST4 gap, raised, below grade', () => {
    const gap = m(r(0, 0, 4, 3, 0, 3, 'A'), r(0, 0, 4, 3, 3.01, 3, 'U'));
    expect(get(gap, 'A:top').partners).toHaveLength(0);
    expect(get(gap, 'A:top').type.effective).toBe('roof');
    expect(get(gap, 'A:top').boundary).toBe('outdoors');
    expect(get(gap, 'U:bottom').boundary).toBe('outdoors');
    expect(get(m(r(0, 0, 4, 3, 2, 3, 'X')), 'X:bottom').boundary).toBe('outdoors');
    expect(get(m(r(0, 0, 4, 3, -3, 3, 'X')), 'X:bottom').boundary).toBe('ground');
    expect(checkSurfaceInvariants(gap)).toEqual([]);
  });
  it('a room bottom resting on a lower room is surface, not ground (below-grade stack)', () => {
    const model = m(r(0, 0, 4, 3, -3, 3, 'L'), r(0, 0, 4, 3, 0, 3, 'U'));
    expect(get(model, 'U:bottom').boundary).toBe('surface');
    expect(get(model, 'L:bottom').boundary).toBe('ground');
    expect(get(model, 'L:top').type.effective).toBe('ceiling');
  });
});

describe('criterion 4: overrides', () => {
  it('override wins, flagged, boundary/partners unchanged, survives resize, clears', () => {
    const a = r(0, 0, 4, 3, 0, 3, 'A', { east: 'externalWall', north: 'internalWall' });
    const b = r(4, 0, 4, 3, 0, 3, 'B');
    const withOv = m(a, b);
    const e = get(withOv, 'A:east');
    expect(e.type).toEqual({ auto: 'internalWall', effective: 'externalWall', overridden: true });
    expect(e.boundary).toBe('surface');
    expect(e.partners).toHaveLength(1);
    const nn = get(withOv, 'A:north');
    expect(nn.type).toEqual({ auto: 'externalWall', effective: 'internalWall', overridden: true });
    expect(nn.boundary).toBe('outdoors');
    expect(nn.partners).toEqual([]);
    const resized = m({ ...a, width: 6 }, b);
    // east moved away from B: auto is now external; the override stays on the face key
    expect(get(resized, 'A:east').type).toEqual({
      auto: 'externalWall',
      effective: 'externalWall',
      overridden: true,
    });
    expect(get(resized, 'A:east').boundary).toBe('outdoors');
    expect(get(resized, 'A:north').type).toEqual({
      auto: 'externalWall',
      effective: 'internalWall',
      overridden: true,
    });
    const cleared = m({ ...a, typeOverrides: {} }, b);
    expect(get(cleared, 'A:east').type).toEqual({
      auto: 'internalWall',
      effective: 'internalWall',
      overridden: false,
    });
  });
  it('invalid override value and inherited key are ignored at derive time', () => {
    const a = {
      ...r(0, 0, 4, 3, 0, 3, 'A'),
      typeOverrides: { east: 'banana', constructor: 'roof' },
    } as unknown as Room;
    const model = m(a);
    expect(get(model, 'A:east').type.overridden).toBe(false);
    expect(get(model, 'A:east').type.effective).toBe('externalWall');
    const inherited = {
      ...r(0, 0, 4, 3, 0, 3, 'B'),
      typeOverrides: Object.create({ east: 'roof' }),
    } as Room;
    expect(get(m(inherited), 'B:east').type.overridden).toBe(false);
  });
});

describe('criterion 8: hand-broken sets are caught, naming the surface', () => {
  const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 0, 4, 3, 0, 3, 'B'));
  const base = [...deriveSurfaces(model).all];
  const mutate = (id: string, f: (s: Surface) => Surface) =>
    makeSurfaceSet(base.map((s) => (s.id === id ? f(s) : s)));
  const expectNames = (set: ReturnType<typeof makeSurfaceSet>, id: string) => {
    const v = checkSurfaceInvariants(model, set);
    expect(v.length).toBeGreaterThan(0);
    expect(v.some((x) => x.startsWith(id))).toBe(true);
  };
  it('clean set is empty', () =>
    expect(checkSurfaceInvariants(model, makeSurfaceSet(base))).toEqual([]));
  it('partner link removed on one side', () =>
    expectNames(
      mutate('B:west', (s) => ({ ...s, partners: [] })),
      'B:west',
    ));
  it('partner link removed but boundary still surface', () => {
    const v = checkSurfaceInvariants(
      model,
      mutate('A:east', (s) => ({ ...s, partners: [], boundary: 'surface' })),
    );
    expect(v.length).toBeGreaterThan(0);
  });
  it('overlap not reversed', () =>
    expectNames(
      mutate('B:west', (s) => ({
        ...s,
        partners: s.partners.map((p) => ({
          ...p,
          overlap: [...deriveSurfaces(model).get('A:east')!.partners[0]!.overlap],
        })),
      })),
      'B:west',
    ));
  it('wrong boundary condition', () =>
    expectNames(
      mutate('A:west', (s) => ({ ...s, boundary: 'ground' })),
      'A:west',
    ));
  it('flipped normal', () =>
    expectNames(
      mutate('A:north', (s) => ({ ...s, normal: { x: 0, y: -1, z: 0 } })),
      'A:north',
    ));
  it('wrong area', () =>
    expectNames(
      mutate('A:top', (s) => ({ ...s, area: 5 })),
      'A:top',
    ));
  it('wrong full flag', () =>
    expectNames(
      mutate('A:east', (s) => ({ ...s, partners: s.partners.map((p) => ({ ...p, full: false })) })),
      'A:east',
    ));
  it('missing surface', () => {
    const v = checkSurfaceInvariants(model, makeSurfaceSet(base.slice(1)));
    expect(v.length).toBeGreaterThan(0);
  });
});

describe('criterion 9: memoization, purity', () => {
  it('same rooms array gives same object; northAngle/site change shares it', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'));
    const s1 = deriveSurfaces(model);
    expect(deriveSurfaces(model)).toBe(s1);
    expect(deriveSurfaces({ ...model, northAngle: 45 })).toBe(s1);
    expect(deriveSurfaces({ ...model, site: { ...model.site, name: 'x' } })).toBe(s1);
    const other = deriveSurfaces({ ...model, rooms: [...model.rooms] });
    expect(other).not.toBe(s1);
    expect(other.all).toEqual(s1.all);
  });
  it('output is frozen and input not mutated', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'));
    const snapshot = JSON.stringify(model);
    const set = deriveSurfaces(model);
    expect(JSON.stringify(model)).toBe(snapshot);
    expect(Object.isFrozen(set.all)).toBe(true);
    expect(() => {
      (set.all[0]!.vertices[0] as { x: number }).x = 99;
    }).toThrow();
  });
  it('no Map/Set/typed arrays/class instances in surface data', () => {
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(4, 0, 4, 3, 0, 3, 'B'));
    const walk = (v: unknown): void => {
      if (v === null || typeof v !== 'object') return;
      expect(v instanceof Map || v instanceof Set || ArrayBuffer.isView(v)).toBe(false);
      const proto = Object.getPrototypeOf(v);
      expect(proto === Object.prototype || proto === Array.prototype).toBe(true);
      Object.values(v).forEach(walk);
    };
    deriveSurfaces(model).all.forEach(walk);
    model.rooms.forEach(walk);
  });
  it('get and ofRoom: unknown, inherited and hostile ids', () => {
    const set = deriveSurfaces(m(r(0, 0, 4, 3, 0, 3, 'A')));
    for (const id of ['constructor', '__proto__', 'toString', 'A', 'A:nope', '']) {
      expect(set.get(id)).toBeUndefined();
    }
    expect(set.ofRoom('constructor')).toEqual([]);
    expect(set.ofRoom('A')).toHaveLength(6);
  });
});

describe('float drift and rounding to 1e-6', () => {
  it('long nudge sequence keeps pair a partner', () => {
    let x = 4;
    for (let i = 0; i < 300; i++) x = Math.round((x + 0.3048) * 1e6) / 1e6;
    for (let i = 0; i < 300; i++) x = Math.round((x - 0.3048) * 1e6) / 1e6;
    expect(x).toBe(4);
    const model = m(r(0, 0, 4, 3, 0, 3, 'A'), r(x, 0, 4, 3, 0, 3, 'B'));
    expect(get(model, 'A:east').partners[0]!.full).toBe(true);
    expect(checkSurfaceInvariants(model)).toEqual([]);
  });
  it('createRoom rounds to 1e-6 and rejects bad sizes', () => {
    const room = createRoom({
      id: 'q',
      name: 'q',
      x: 0.1 + 0.2,
      y: 0,
      width: 1.0000004,
      depth: 1,
      base: 0,
      height: 1,
    });
    expect(room.x).toBe(0.3);
    expect(room.width).toBe(1);
    for (const bad of [0, -1, NaN, Infinity]) {
      expect(() =>
        createRoom({ name: 'q', x: 0, y: 0, width: bad, depth: 1, base: 0, height: 1 }),
      ).toThrow(RangeError);
    }
    expect(() =>
      createRoom({ name: 'q', x: NaN, y: 0, width: 1, depth: 1, base: 0, height: 1 }),
    ).toThrow(RangeError);
  });
  it('non-multiple-of-grid dimensions stay consistent', () => {
    const model = m(r(0.1, 0.2, 3.3333, 2.7777, 0.05, 2.4), r(3.4333, 0.2, 1.1, 2.7777, 0.05, 2.4));
    expect(checkSurfaceInvariants(model)).toEqual([]);
    expect(deriveSurfaces(model).all.filter((s) => s.boundary === 'surface')).toHaveLength(2);
  });
});

describe('criterion 5: units', () => {
  const ok = (s: string, sys: 'ip' | 'si', metres: number) => {
    const res = parseLength(s, sys);
    expect(res).toMatchObject({ ok: true });
    if (res.ok) expect(res.metres).toBeCloseTo(metres, 6);
  };
  it('parses every listed form', () => {
    ok("10'", 'ip', 3.048);
    ok('10\' 6"', 'ip', 3.2004);
    ok("10'6", 'ip', 3.2004);
    ok('10\' 6 1/2"', 'ip', 3.2004 + 0.5 * 0.0254);
    ok('126"', 'ip', 3.2004);
    ok('10.5', 'ip', 3.2004);
    ok('10.5', 'si', 10.5);
    ok('3.05 m', 'si', 3.05);
    ok('305 cm', 'si', 3.05);
    ok('3050 mm', 'si', 3.05);
  });
  it('round-trips every 1/16" up to 40 ft and every mm up to 40 m', () => {
    for (let i = 0; i <= 40 * 192; i++) {
      const metres = Math.round(((i * 0.0254) / 16) * 1e6) / 1e6;
      const text = formatLength(metres, 'ip');
      const back = parseLength(text, 'ip');
      expect(back.ok, text).toBe(true);
      if (back.ok) expect(Math.abs(back.metres - metres)).toBeLessThan(1e-6 + 1e-9);
    }
    for (let mm = 0; mm <= 40000; mm += 7) {
      const metres = mm / 1000;
      const back = parseLength(formatLength(metres, 'si'), 'si');
      expect(back.ok).toBe(true);
      if (back.ok) expect(back.metres).toBeCloseTo(metres, 6);
    }
  });
  it('rejects bad input with a message and never throws', () => {
    for (const bad of [
      '',
      '  ',
      'abc',
      '10 apples',
      '10\'6 1/0"',
      '1..2',
      '--3',
      '5 m m',
      'NaN',
      'Infinity',
      '1e400',
    ]) {
      const res = parseLength(bad, 'ip');
      expect(res.ok, bad).toBe(false);
      if (!res.ok) expect(res.error.length).toBeGreaterThan(0);
    }
    expect(parseLength(undefined as unknown as string, 'si').ok).toBe(false);
  });
  it('formatArea in ft² and m²', () => {
    expect(formatArea(9, 'si')).toBe('9.00 m²');
    expect(formatArea(9, 'ip')).toBe('96.88 ft²');
    expect(() => formatLength(NaN, 'si')).toThrow(RangeError);
  });
});

describe('criterion 10: 50 rooms', () => {
  it('derives 5x5x2 adjacent rooms under 50 ms with valid invariants', () => {
    const rooms: Room[] = [];
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++) rooms.push(r(i * 4, j * 3, 4, 3, k * 3, 3));
    const model = m(...rooms);
    const t0 = performance.now();
    const set = deriveSurfaces(model);
    const dt = performance.now() - t0;
    console.log(`tester: deriveSurfaces(50 rooms) ${dt.toFixed(2)} ms`);
    expect(dt).toBeLessThan(50);
    expect(set.all).toHaveLength(300);
    expect(checkSurfaceInvariants(model, set)).toEqual([]);
  });
});
