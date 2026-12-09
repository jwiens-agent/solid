// Tester round-1 tests for T6 (card t_73c852cc): architect items 1-3, black-box via the public API.
import { describe, expect, it } from 'vitest';
import { deriveSurfaces, makeSurfaceSet } from './surfaces';
import type { Surface } from './surfaces';
import { checkSurfaceInvariants } from './invariants';
import { createRoom } from './room';
import type { Model, Room } from './types';

const site = { name: null, latitude: null, longitude: null, timeZone: null, elevation: null };
function rm(id: string, x: number, y: number, w: number, d: number, base = 0, h = 3): Room {
  return createRoom({ id, name: id, x, y, width: w, depth: d, base, height: h });
}
function mdl(...rooms: Room[]): Model {
  return { rooms, northAngle: 0, site } as Model;
}
function mutate(model: Model, f: (s: Surface) => Surface): string[] {
  const set = makeSurfaceSet(deriveSurfaces(model).all.map(f));
  return checkSurfaceInvariants(model, set);
}
const F1 = () => mdl(rm('A', 0, 0, 4, 3), rm('B', 4, 0, 4, 3));
const P1 = () => mdl(rm('A', 0, 0, 4, 3), rm('B', 4, 1, 4, 3));

describe('round 1: geometric partner check', () => {
  it('unmutated fixtures give []', () => {
    expect(checkSurfaceInvariants(F1())).toEqual([]);
    expect(checkSurfaceInvariants(P1())).toEqual([]);
  });
  it('link dropped on ONE side only names that surface', () => {
    const v = mutate(F1(), (s) => (s.id === 'A:east' ? { ...s, partners: [] } : s));
    expect(v.some((x) => x.startsWith('A:east') && x.includes('missing partner B:west'))).toBe(
      true,
    );
  });
  it('link dropped on both sides names both surfaces', () => {
    const v = mutate(F1(), (s) => (s.partners.length ? { ...s, partners: [] } : s));
    expect(v.some((x) => x.startsWith('A:east') && x.includes('missing partner'))).toBe(true);
    expect(v.some((x) => x.startsWith('B:west') && x.includes('missing partner'))).toBe(true);
  });
  it('overlap shrunk on one side is caught', () => {
    const v = mutate(P1(), (s) =>
      s.id === 'B:west'
        ? {
            ...s,
            partners: s.partners.map((p) => ({
              ...p,
              overlap: p.overlap.map((q) => ({ ...q, z: q.z * 0.5 })),
            })),
          }
        : s,
    );
    expect(v.length).toBeGreaterThan(0);
    expect(v.some((x) => x.startsWith('B:west'))).toBe(true);
  });
  it('wrong area on one side is caught', () => {
    const v = mutate(P1(), (s) =>
      s.id === 'A:east' ? { ...s, partners: s.partners.map((p) => ({ ...p, area: 7 })) } : s,
    );
    expect(v.some((x) => x.startsWith('A:east') && x.includes('area'))).toBe(true);
  });
  it('invented partner between non-touching rooms is caught', () => {
    const model = mdl(rm('A', 0, 0, 4, 3), rm('B', 10, 0, 4, 3));
    const v = mutate(model, (s) =>
      s.id === 'A:east'
        ? {
            ...s,
            partners: [
              {
                surfaceId: 'B:west',
                roomId: 'B',
                face: 'west',
                overlap: s.vertices,
                area: 9,
                full: true,
              },
            ] as unknown as Surface['partners'],
          }
        : s,
    );
    expect(v.length).toBeGreaterThan(0);
  });
  it('50 rooms: the checker returns [] quickly', () => {
    const rooms: Room[] = [];
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 5; j++)
        for (let k = 0; k < 2; k++) rooms.push(rm(`r${i}_${j}_${k}`, i * 4, j * 3, 4, 3, k * 3));
    const model = mdl(...rooms);
    const t = performance.now();
    expect(checkSurfaceInvariants(model)).toEqual([]);
    const ms = performance.now() - t;
    console.log(`checkSurfaceInvariants(50 rooms): ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(500);
  });
});

describe('round 1: type overrides in derive and checker', () => {
  for (const bad of [null, 5, 'x', true, []] as unknown[]) {
    it(`typeOverrides=${JSON.stringify(bad)} never throws`, () => {
      const room = { ...rm('A', 0, 0, 4, 3), typeOverrides: bad } as unknown as Room;
      const model = mdl(room);
      expect(() => deriveSurfaces(model)).not.toThrow();
      expect(() => checkSurfaceInvariants(model)).not.toThrow();
      expect(checkSurfaceInvariants(model)).toEqual([]);
    });
  }
  it('inherited keys are ignored', () => {
    const room = {
      ...rm('A', 0, 0, 4, 3),
      typeOverrides: Object.create({ north: 'window' }),
    } as unknown as Room;
    expect(checkSurfaceInvariants(mdl(room))).toEqual([]);
  });
  it("{north:'bogus'} reports exactly one violation naming the surface", () => {
    const room = { ...rm('A', 0, 0, 4, 3), typeOverrides: { north: 'bogus' } } as unknown as Room;
    expect(checkSurfaceInvariants(mdl(room))).toEqual(['A:north: invalid type override "bogus"']);
  });
});
