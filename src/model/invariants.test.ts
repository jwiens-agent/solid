import { describe, expect, it } from 'vitest';
import { checkSurfaceInvariants } from './invariants';
import { deriveSurfaces, makeSurfaceSet } from './surfaces';
import type { Surface } from './surfaces';
import { box, fixtures, modelOf } from './testFixtures';
import type { Room, Vec3 } from './types';

/** A deep, mutable copy of the derived surfaces, for breaking by hand. */
function copyAll(model = fixtures.F1()): Surface[] {
  return structuredClone(deriveSurfaces(model).all) as Surface[];
}
function find(all: Surface[], id: string): Surface {
  const s = all.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return s;
}
function violations(all: Surface[], model = fixtures.F1()): string[] {
  return checkSurfaceInvariants(model, makeSurfaceSet(all));
}

describe('checkSurfaceInvariants', () => {
  it('returns [] for an untouched copy', () => {
    expect(violations(copyAll())).toEqual([]);
  });
  it('returns [] for the empty model', () => {
    expect(checkSurfaceInvariants(modelOf())).toEqual([]);
  });
  it('flags a partner link removed on one side', () => {
    const all = copyAll();
    find(all, 'B:west').partners = [];
    const out = violations(all);
    expect(out.some((m) => m.startsWith('A:east:') && m.includes('does not list'))).toBe(true);
    expect(out.some((m) => m.startsWith('B:west:'))).toBe(true); // boundary and type no longer fit
  });
  it('flags an overlap whose vertex order is not reversed', () => {
    const all = copyAll();
    const a = find(all, 'A:east').partners[0]!;
    find(all, 'B:west').partners[0]!.overlap = a.overlap.map((p) => ({ ...p })) as Vec3[];
    const out = violations(all);
    expect(out.some((m) => m.startsWith('A:east:') && m.includes('reversed'))).toBe(true);
  });
  it('flags a wrong boundary condition', () => {
    const all = copyAll();
    find(all, 'A:west').boundary = 'surface';
    find(all, 'A:bottom').boundary = 'outdoors';
    const out = violations(all);
    expect(out.some((m) => m.startsWith('A:west:') && m.includes('boundary'))).toBe(true);
    expect(out.some((m) => m.startsWith('A:bottom:') && m.includes('boundary'))).toBe(true);
  });
  it('flags a flipped normal and reversed vertices', () => {
    const all = copyAll();
    const s = find(all, 'A:north');
    s.normal = { x: 0, y: -1, z: 0 };
    const t = find(all, 'B:top');
    t.vertices = [...t.vertices].reverse();
    const out = violations(all);
    expect(out.some((m) => m.startsWith('A:north:') && m.includes('normal'))).toBe(true);
    expect(out.some((m) => m.startsWith('B:top:'))).toBe(true);
  });
  it('flags wrong area, wrong type, wrong full flag, missing surface and duplicate room ids', () => {
    const all = copyAll();
    find(all, 'A:top').area = 11;
    find(all, 'A:east').type.effective = 'roof';
    find(all, 'B:west').partners[0]!.full = false;
    const out = violations(all.filter((s) => s.id !== 'B:south'));
    expect(out.some((m) => m.startsWith('A:top:') && m.includes('area'))).toBe(true);
    expect(out.some((m) => m.startsWith('A:east:') && m.includes('type'))).toBe(true);
    expect(out.some((m) => m.startsWith('B:west:') && m.includes('full'))).toBe(true);
    expect(out.some((m) => m.startsWith('B:south:') && m.includes('missing'))).toBe(true);
    const dup = modelOf(box(0, 0, 1, 1, 0, 1, 'X'), box(5, 5, 1, 1, 0, 1, 'X'));
    expect(checkSurfaceInvariants(dup).some((m) => m.includes('duplicate room id'))).toBe(true);
  });
  it('flags an overlap outside the surface and a partner that does not exist', () => {
    const all = copyAll();
    find(all, 'A:east').partners[0]!.overlap = find(all, 'A:east').partners[0]!.overlap.map(
      (p) => ({
        ...p,
        y: p.y + 5,
      }),
    );
    find(all, 'B:east').partners = [
      { surfaceId: 'Z:west', roomId: 'Z', face: 'west', overlap: [], area: 1, full: false },
    ];
    const out = violations(all);
    expect(out.some((m) => m.startsWith('A:east:') && m.includes('outside'))).toBe(true);
    expect(out.some((m) => m.startsWith('B:east:') && m.includes('Z:west'))).toBe(true);
  });
  it('returns [] for every §3.13 fixture', () => {
    for (const [name, make] of Object.entries(fixtures)) {
      expect(checkSurfaceInvariants(make()), name).toEqual([]);
    }
  });
});

describe('geometric partner check (independent of surfaces.ts)', () => {
  /** Drop the A:east <-> B:west link on both sides, keeping boundary and type consistent. */
  function dropLink(all: Surface[]): void {
    for (const id of ['A:east', 'B:west']) {
      const s = find(all, id);
      s.partners = [];
      s.boundary = 'outdoors';
      s.type = { auto: 'externalWall', effective: 'externalWall', overridden: false };
    }
  }
  it('flags a partner link dropped on both sides', () => {
    const all = copyAll();
    dropLink(all);
    const out = violations(all);
    expect(out).toContain('A:east: missing partner B:west');
    expect(out).toContain('B:west: missing partner A:east');
  });
  it('flags overlaps shrunk the same way on both sides', () => {
    const all = copyAll();
    for (const id of ['A:east', 'B:west']) {
      const p = find(all, id).partners[0]!;
      p.overlap = p.overlap.map((v) => ({ ...v, y: v.y === 0 ? 1 : 2 })) as Vec3[];
      p.area = 3;
      p.full = false;
    }
    const out = violations(all);
    expect(out.some((m) => m.startsWith('A:east:') && m.includes('true intersection'))).toBe(true);
    expect(out.some((m) => m.startsWith('B:west:') && m.includes('true intersection'))).toBe(true);
    expect(out.some((m) => m.startsWith('A:east:') && m.includes('area'))).toBe(true);
  });
  it('flags a partner rewritten to a non-opposite face, with the back-link changed', () => {
    const all = copyAll();
    const a = find(all, 'A:east');
    const b = find(all, 'B:west');
    a.partners = [{ ...a.partners[0]!, surfaceId: 'B:north', face: 'north' }];
    find(all, 'B:north').partners = [{ ...b.partners[0]!, surfaceId: 'A:east', face: 'east' }];
    b.partners = [];
    const out = violations(all);
    expect(out).toContain('A:east: partner B:north is not the opposite face');
    expect(out).toContain('A:east: missing partner B:west');
  });
  it('flags a wrong overlap area on both sides', () => {
    const all = copyAll(fixtures.P1());
    for (const id of ['A:east', 'B:west']) find(all, id).partners[0]!.area = 10;
    const out = violations(all, fixtures.P1());
    expect(out.some((m) => m.startsWith('A:east:') && m.includes('true area'))).toBe(true);
    expect(out.some((m) => m.startsWith('B:west:') && m.includes('true area'))).toBe(true);
  });
  it('flags a partner listed twice', () => {
    const all = copyAll();
    const a = find(all, 'A:east');
    a.partners = [a.partners[0]!, a.partners[0]!];
    expect(violations(all).some((m) => m.startsWith('A:east:') && m.includes('twice'))).toBe(true);
  });
  it('checks 50 rooms in well under 50 ms and logs the time', () => {
    const rooms = [];
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) rooms.push(box(i * 4, j * 3, 4, 3, k * 3, 3, `r${i}${j}${k}`));
    const m = modelOf(...rooms);
    const set = deriveSurfaces(m);
    const t0 = performance.now();
    const out = checkSurfaceInvariants(m, set);
    const ms = performance.now() - t0;
    console.log(`checkSurfaceInvariants(50 rooms): ${ms.toFixed(2)} ms`);
    expect(out).toEqual([]);
    expect(ms).toBeLessThan(50);
  });
});

describe('type overrides in the checker', () => {
  const withOverrides = (typeOverrides: unknown) =>
    modelOf({ ...box(0, 0, 4, 3, 0, 3, 'A'), typeOverrides } as unknown as Room);
  it('does not throw on null, non-object or inherited overrides', () => {
    for (const bad of [null, undefined, 5, 'x', Object.create({ north: 'roof' })]) {
      const m = withOverrides(bad);
      expect(() => checkSurfaceInvariants(m)).not.toThrow();
      expect(checkSurfaceInvariants(m)).toEqual([]);
    }
  });
  it('reports an invalid override value by surface, not a misleading message', () => {
    const out = checkSurfaceInvariants(withOverrides({ north: 'bogus' }));
    expect(out).toEqual(['A:north: invalid type override "bogus"']);
  });
  it('accepts a valid override', () => {
    expect(checkSurfaceInvariants(withOverrides({ top: 'roof' }))).toEqual([]);
  });
});
