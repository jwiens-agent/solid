import { describe, expect, it } from 'vitest';
import type { ProjectState } from '../core/state';
import { emptyModel } from '../core/state';
import { fromProjectJson, toProjectJson, validateRoom } from './project';
import { setSiteSettings, setTypeOverride } from './ops';
import { deriveSurfaces } from './surfaces';
import { fixtures } from './testFixtures';
import type { Model } from './types';

const IP = { units: 'IP', gridSize: 0.3048, snap: true } as const;
const SI = { units: 'SI', gridSize: 0.5, snap: false } as const;
const DENVER = {
  name: 'Denver',
  latitude: 39.75,
  longitude: -104.87,
  timeZone: -7,
  elevation: 1610.26,
};

const roundTrip = (p: ProjectState): ProjectState => {
  const r = fromProjectJson(toProjectJson(p));
  if ('error' in r) throw new Error(r.error);
  return r;
};
const file = (over: Record<string, unknown> = {}, drop: string[] = []): string => {
  const base: Record<string, unknown> = JSON.parse(
    toProjectJson({ model: fixtures.F1(), settings: IP }),
  );
  Object.assign(base, over);
  for (const k of drop) delete base[k];
  return JSON.stringify(base);
};
const errorOf = (text: string): string => {
  const r = fromProjectJson(text);
  if (!('error' in r)) throw new Error('expected an error');
  return r.error;
};

describe('round trip (T17 AC1)', () => {
  it('keeps rooms and type overrides, in both unit systems', () => {
    let model = fixtures.R3();
    model = setTypeOverride(model, 'B', 'east', 'internalWall');
    for (const settings of [IP, SI]) {
      const p: ProjectState = { model, settings };
      expect(roundTrip(p)).toEqual(p);
    }
  });

  it('is deterministic text', () => {
    const p: ProjectState = { model: fixtures.T2(), settings: IP };
    expect(toProjectJson(p)).toBe(toProjectJson(roundTrip(p)));
  });

  it('writes the format and schema version', () => {
    const j = JSON.parse(toProjectJson({ model: emptyModel(), settings: IP }));
    expect(j).toMatchObject({ format: 'solid-project', schemaVersion: 1, rooms: [] });
  });
});

describe('rejections (T17 AC1)', () => {
  it.each([
    ['text that is not JSON', 'not json', 'The file is not valid JSON'],
    ['a wrong format', file({ format: 'other' }), 'format must be "solid-project"'],
    ['no format', file({}, ['format']), 'format must be "solid-project"'],
    ['a newer schemaVersion', file({ schemaVersion: 2 }), 'made by a newer version of solid'],
    ['a missing schemaVersion', file({}, ['schemaVersion']), 'schemaVersion must be 1'],
    ['bad units', file({ units: 'metric' }), 'units must be "IP" or "SI"'],
    ['a zero grid', file({ gridSize: 0 }), 'gridSize must be a number greater than zero'],
    ['a negative grid', file({ gridSize: -1 }), 'gridSize'],
    ['a text grid', file({ gridSize: '1' }), 'gridSize'],
    ['bad snap', file({ snap: 'yes' }), 'snap must be true or false'],
    ['rooms that are not a list', file({ rooms: {} }), 'rooms must be a list'],
  ])('%s', (_name, text, message) => {
    expect(errorOf(text)).toContain(message);
  });

  it('rejects a bad room, naming its place and field', () => {
    const rooms = JSON.parse(file()).rooms;
    rooms[1].width = 0;
    expect(errorOf(file({ rooms }))).toBe('Room 2: width must be greater than zero');
  });

  it('rejects a non-finite number (1e999 reads as Infinity)', () => {
    const text = file().replace('"x":0', '"x":1e999');
    expect(errorOf(text)).toBe('Room 1: x must be a finite number');
  });

  it('rejects a duplicate id', () => {
    const rooms = JSON.parse(file()).rooms;
    rooms[1].id = rooms[0].id;
    expect(errorOf(file({ rooms }))).toMatch(/Room 2: duplicate id/);
  });

  it('rejects an unknown face or type', () => {
    const rooms = JSON.parse(file()).rooms;
    rooms[0].typeOverrides = { up: 'roof' };
    expect(errorOf(file({ rooms }))).toContain('unknown face "up"');
    rooms[0].typeOverrides = { east: 'glass' };
    expect(errorOf(file({ rooms }))).toContain('typeOverrides.east');
  });
});

describe('validateRoom', () => {
  const good = () => ({
    id: 'a',
    name: 'A',
    x: 0,
    y: 1,
    width: 2,
    depth: 3,
    base: 0,
    height: 3,
    typeOverrides: { east: 'externalWall' },
  });

  it('accepts a valid room, with or without overrides', () => {
    expect(validateRoom(good())).toEqual({ ok: true, room: good() });
    const { typeOverrides: _unused, ...bare } = good();
    void _unused;
    expect(validateRoom(bare)).toEqual({ ok: true, room: { ...bare, typeOverrides: {} } });
  });

  it.each([
    ['a non-object', 5, 'object'],
    ['an empty id', { ...good(), id: '' }, 'id'],
    ['a number id', { ...good(), id: 3 }, 'id'],
    ['a number name', { ...good(), name: 3 }, 'name'],
    ['a text x', { ...good(), x: '0' }, 'x must be a finite number'],
    ['NaN y', { ...good(), y: NaN }, 'y must be a finite number'],
    ['Infinity base', { ...good(), base: Infinity }, 'base must be a finite number'],
    ['width 0', { ...good(), width: 0 }, 'width must be greater than zero'],
    ['negative depth', { ...good(), depth: -1 }, 'depth must be greater than zero'],
    ['height 0', { ...good(), height: 0 }, 'height must be greater than zero'],
    ['overrides as a list', { ...good(), typeOverrides: [] }, 'typeOverrides'],
    ['an unknown face', { ...good(), typeOverrides: { side: 'roof' } }, 'unknown face'],
    ['an unknown type', { ...good(), typeOverrides: { east: 'x' } }, 'unknown surface type'],
  ])('rejects %s', (_n, value, message) => {
    const r = validateRoom(value);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain(message);
  });
});

describe('north angle and site (T17 AC7)', () => {
  it('round-trips northAngle 30 and the Denver site exactly', () => {
    const model: Model = { ...fixtures.F1(), northAngle: 30, site: DENVER };
    expect(roundTrip({ model, settings: IP })).toEqual({ model, settings: IP });
  });

  it('round-trips an empty site with nulls', () => {
    const p: ProjectState = { model: fixtures.S1(), settings: SI };
    const text = toProjectJson(p);
    expect(JSON.parse(text).site).toEqual({
      name: null,
      latitude: null,
      longitude: null,
      timeZone: null,
      elevation: null,
    });
    expect(roundTrip(p)).toEqual(p);
  });

  it('opens a file without northAngle and site with 0 and an empty site', () => {
    const r = fromProjectJson(file({}, ['northAngle', 'site']));
    if ('error' in r) throw new Error(r.error);
    expect(r.model.northAngle).toBe(0);
    expect(r.model.site).toEqual(emptyModel().site);
  });

  it.each([
    ['a text northAngle', { northAngle: 'north' }],
    ['a null northAngle', { northAngle: null }],
  ])('rejects %s, naming the field', (_n, over) => {
    expect(errorOf(file(over))).toMatch(/^northAngle: /);
  });

  it('rejects a non-finite northAngle (1e999)', () => {
    expect(errorOf(file().replace('"northAngle":0', '"northAngle":1e999'))).toMatch(
      /^northAngle: /,
    );
  });

  it('normalizes a northAngle outside [0, 360)', () => {
    const r = fromProjectJson(file({ northAngle: -30 }));
    if ('error' in r) throw new Error(r.error);
    expect(r.model.northAngle).toBe(330);
  });

  it.each([
    ['latitude', { latitude: 91 }, 'Latitude'],
    ['latitude', { latitude: -90.5 }, 'Latitude'],
    ['longitude', { longitude: 181 }, 'Longitude'],
    ['timeZone', { timeZone: 14.5 }, 'Time zone'],
    ['timeZone', { timeZone: -12.5 }, 'Time zone'],
    ['elevation', { elevation: 8900 }, 'Elevation'],
    ['elevation', { elevation: -301 }, 'Elevation'],
    ['name', { name: 'x'.repeat(101) }, 'Site name'],
    ['name', { name: 5 }, 'Site name'],
    ['latitude', { latitude: 'north' }, 'Latitude'],
  ])('rejects a bad site %s: %j', (_f, site, label) => {
    const m = errorOf(file({ site: { ...DENVER, ...site } }));
    expect(m).toMatch(/^site: /);
    expect(m).toContain(label);
  });

  it('rejects a site that is not an object', () => {
    expect(errorOf(file({ site: 'Denver' }))).toMatch(/^site: /);
  });

  it('accepts the edge values of every range', () => {
    const site = { name: null, latitude: -90, longitude: 180, timeZone: 5.5, elevation: 8899.9 };
    const r = fromProjectJson(file({ site }));
    expect('error' in r).toBe(false);
  });

  it('saves no surface, partner or boundary keys (D26)', () => {
    const model = setSiteSettings(fixtures.P1(), { northAngle: 30, site: DENVER });
    const text = toProjectJson({ model, settings: IP });
    expect(text).not.toMatch(/surface|partner|boundar|overlap|vertices|normal/i);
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
  });

  it('ignores derived data that a file carries', () => {
    const text = file({ surfaces: [{ id: 'x', boundary: 'surface' }], partners: [1] });
    const r = fromProjectJson(text);
    if ('error' in r) throw new Error(r.error);
    expect(r).not.toHaveProperty('surfaces');
    expect(deriveSurfaces(r.model).all.length).toBe(12);
  });
});

describe('derived surfaces after a round trip (T17 AC8, D26)', () => {
  it.each(['R3', 'T2', 'ST3'] as const)('%s: the same ids, vertices, boundaries, partners', (n) => {
    const before = fixtures[n]();
    const after = roundTrip({ model: before, settings: IP }).model;
    expect(after).not.toBe(before);
    expect(deriveSurfaces(after)).toEqual(deriveSurfaces(before));
    expect(deriveSurfaces(after).all.length).toBeGreaterThan(0);
  });

  it('keeps a type override on the derived surface', () => {
    const before = setTypeOverride(fixtures.F1(), 'A', 'east', 'externalWall');
    const after = roundTrip({ model: before, settings: IP }).model;
    expect(deriveSurfaces(after)).toEqual(deriveSurfaces(before));
  });
});
