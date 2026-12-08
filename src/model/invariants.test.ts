import { describe, expect, it } from 'vitest';
import { checkSurfaceInvariants } from './invariants';
import { deriveSurfaces, makeSurfaceSet } from './surfaces';
import type { Surface } from './surfaces';
import { box, fixtures, modelOf } from './testFixtures';
import type { Vec3 } from './types';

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
});
