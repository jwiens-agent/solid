import { describe, expect, it } from 'vitest';
import { deriveSurfaces } from './surfaces';
import { fixtures } from './testFixtures';
import { fromProjectJson, toProjectJson } from './project';
import type { ProjectState } from '../core/state';

// Tester cases for T17 AC1, AC7, AC8 (independent of the developer's tests).
const settings = { units: 'SI' as const, gridSize: 1, snap: true };
const base = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'solid-project',
    schemaVersion: 1,
    units: 'IP',
    gridSize: 0.3048,
    snap: true,
    rooms: [],
    ...over,
  });
const ok = (text: string): ProjectState => {
  const r = fromProjectJson(text);
  if ('error' in r) throw new Error(r.error);
  return r;
};
const err = (text: string): string => {
  const r = fromProjectJson(text);
  if (!('error' in r)) throw new Error('expected error');
  return r.error;
};

describe('T17 tester: project file', () => {
  it('AC8: deriveSurfaces of the reopened model equals the saved one (R3, T2, ST3)', () => {
    for (const name of ['R3', 'T2', 'ST3'] as const) {
      const model = fixtures[name]();
      const back = ok(toProjectJson({ model, settings }));
      expect(deriveSurfaces(back.model), name).toEqual(deriveSurfaces(model));
    }
  });

  it('AC1: round trip keeps overrides in IP and SI, and output is stable', () => {
    for (const units of ['IP', 'SI'] as const) {
      const model = fixtures.F1();
      const rooms = model.rooms.map((r, i) =>
        i === 0 ? { ...r, typeOverrides: { east: 'externalWall' as const } } : r,
      );
      const state = { model: { ...model, rooms }, settings: { ...settings, units } };
      const text = toProjectJson(state);
      const back = ok(text);
      expect(back).toEqual(state);
      expect(toProjectJson(back)).toBe(text);
    }
  });

  it('AC7: northAngle -30 opens as 330; 360 and 390 normalise; extra keys are ignored', () => {
    expect(ok(base({ northAngle: -30 })).model.northAngle).toBe(330);
    expect(ok(base({ northAngle: 390 })).model.northAngle).toBe(30);
    const m = ok(base({ surfaces: [1], partners: [2], boundaries: [3], extra: true })).model;
    expect(m.rooms).toEqual([]);
    expect(m.northAngle).toBe(0);
    expect(m.site).toEqual({
      name: null,
      latitude: null,
      longitude: null,
      timeZone: null,
      elevation: null,
    });
  });

  it('AC7: saved JSON has only the documented top-level keys', () => {
    const text = toProjectJson({ model: fixtures.ST3(), settings });
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(
      [
        'format',
        'gridSize',
        'northAngle',
        'rooms',
        'schemaVersion',
        'site',
        'snap',
        'units',
      ].sort(),
    );
    expect(text).not.toMatch(/surface|partner|boundar|overlap/i);
  });

  it('AC7: bad northAngle and each bad site field name the field', () => {
    expect(err(base({ northAngle: 'x' }))).toMatch(/northAngle/);
    expect(err(base({ northAngle: null }))).toMatch(/northAngle/);
    expect(err(base().replace('"rooms"', '"northAngle":1e999,"rooms"'))).toMatch(/northAngle/);
    const site = (o: Record<string, unknown>) => ({
      name: null,
      latitude: null,
      longitude: null,
      timeZone: null,
      elevation: null,
      ...o,
    });
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ latitude: 91 }, /latitude/i],
      [{ latitude: -91 }, /latitude/i],
      [{ longitude: 181 }, /longitude/i],
      [{ longitude: -181 }, /longitude/i],
      [{ timeZone: 15 }, /time ?zone/i],
      [{ timeZone: -13 }, /time ?zone/i],
      [{ elevation: -301 }, /elevation/i],
      [{ elevation: 9000 }, /elevation/i],
      [{ latitude: 'a' }, /latitude/i],
    ];
    for (const [o, re] of cases)
      expect(err(base({ site: site(o) })), JSON.stringify(o)).toMatch(re);
  });

  it('AC1: never throws on junk input', () => {
    for (const t of ['', 'null', '[]', '1', '"x"', '{}', '{"format":"solid-project"}']) {
      expect(() => fromProjectJson(t)).not.toThrow();
      expect(err(t)).toBeTruthy();
    }
  });
});
