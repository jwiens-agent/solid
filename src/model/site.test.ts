import { describe, expect, it } from 'vitest';
import { sameSite } from './site';
import {
  ELEVATION_MAX_EXCLUSIVE,
  normalizeNorthAngle,
  validateNorthAngle,
  validateSite,
} from './site';
import { setSiteSettings } from './ops';
import { deriveSurfaces } from './surfaces';
import { fixtures } from './testFixtures';

const base = { name: null, latitude: null, longitude: null, timeZone: null, elevation: null };

function errorsOf(input: unknown): string[] {
  const r = validateSite(input);
  if (r.ok) throw new Error('expected a rejection');
  return r.errors;
}

describe('normalizeNorthAngle (§3.14)', () => {
  it('maps into [0, 360)', () => {
    expect(normalizeNorthAngle(-30)).toBe(330);
    expect(normalizeNorthAngle(360)).toBe(0);
    expect(normalizeNorthAngle(400)).toBe(40);
    expect(normalizeNorthAngle(0)).toBe(0);
    expect(normalizeNorthAngle(-720)).toBe(0);
    expect(normalizeNorthAngle(359.9999999)).toBe(0); // rounds to 360, which is 0
    expect(normalizeNorthAngle(-1e-9)).toBe(0);
    expect(Object.is(normalizeNorthAngle(-0), 0)).toBe(true);
    expect(normalizeNorthAngle(12.3456789)).toBe(12.345679);
    expect(normalizeNorthAngle(1e9 + 0.5)).toBeGreaterThanOrEqual(0);
  });
  it('rejects non-finite values', () => {
    expect(() => normalizeNorthAngle(NaN)).toThrow(RangeError);
    expect(() => normalizeNorthAngle(Infinity)).toThrow(RangeError);
    expect(() => normalizeNorthAngle('4' as unknown as number)).toThrow(RangeError);
  });
  it('validateNorthAngle reports instead of throwing', () => {
    expect(validateNorthAngle(-30)).toEqual({ ok: true, value: 330 });
    const bad = validateNorthAngle(NaN);
    expect(bad.ok).toBe(false);
    expect(validateNorthAngle(undefined).ok).toBe(false);
  });
});

describe('validateSite: accepted values', () => {
  it('accepts nulls, and treats missing fields as not set', () => {
    expect(validateSite(base)).toEqual({ ok: true, site: base });
    expect(validateSite({})).toEqual({ ok: true, site: base });
  });
  it('accepts both ends of every range', () => {
    const r = validateSite({
      name: 'x',
      latitude: -90,
      longitude: 180,
      timeZone: -12,
      elevation: -300,
    });
    expect(r).toEqual({
      ok: true,
      site: { name: 'x', latitude: -90, longitude: 180, timeZone: -12, elevation: -300 },
    });
    for (const [field, lo, hi] of [
      ['latitude', -90, 90],
      ['longitude', -180, 180],
      ['timeZone', -12, 14],
      ['elevation', -300, 8899.999],
    ] as const) {
      expect(validateSite({ ...base, [field]: lo }).ok, `${field} ${lo}`).toBe(true);
      expect(validateSite({ ...base, [field]: hi }).ok, `${field} ${hi}`).toBe(true);
    }
    expect(validateSite({ ...base, timeZone: 5.5 }).ok).toBe(true);
  });
  it('trims the name, turns an empty one into null, and allows 100 characters', () => {
    expect(validateSite({ ...base, name: '  Denver  ' })).toMatchObject({
      ok: true,
      site: { name: 'Denver' },
    });
    expect(validateSite({ ...base, name: '   ' })).toMatchObject({
      ok: true,
      site: { name: null },
    });
    expect(validateSite({ ...base, name: 'a'.repeat(100) }).ok).toBe(true);
    expect(validateSite({ ...base, name: ` ${'a'.repeat(100)} ` }).ok).toBe(true); // trimmed first
  });
  it('returns a fresh object and never -0', () => {
    const input = { ...base, latitude: -0 };
    const r = validateSite(input);
    expect(r.ok && Object.is(r.site.latitude, 0)).toBe(true);
    expect(r.ok && r.site).not.toBe(input);
  });
});

describe('validateSite: rejected values name the field and its range', () => {
  it('latitude, longitude, time zone and elevation', () => {
    expect(errorsOf({ ...base, latitude: 90.5 })).toEqual([
      expect.stringMatching(/Latitude.*-90 to 90/),
    ]);
    expect(errorsOf({ ...base, latitude: -91 })[0]).toMatch(/Latitude/);
    expect(errorsOf({ ...base, longitude: -181 })).toEqual([
      expect.stringMatching(/Longitude.*-180 to 180/),
    ]);
    expect(errorsOf({ ...base, timeZone: 14.5 })).toEqual([
      expect.stringMatching(/Time zone.*-12 to 14/),
    ]);
    expect(errorsOf({ ...base, timeZone: -12.5 })[0]).toMatch(/Time zone/);
    expect(errorsOf({ ...base, elevation: 8900 })).toEqual([
      expect.stringMatching(/Elevation.*-300 m to below 8900 m/),
    ]);
    expect(errorsOf({ ...base, elevation: ELEVATION_MAX_EXCLUSIVE + 1 })[0]).toMatch(/Elevation/);
    expect(errorsOf({ ...base, elevation: -300.5 })[0]).toMatch(/Elevation/);
  });
  it('the name', () => {
    expect(errorsOf({ ...base, name: 5 })).toEqual([expect.stringMatching(/Site name.*100/)]);
    expect(errorsOf({ ...base, name: 'a'.repeat(101) })).toEqual([
      expect.stringMatching(/Site name.*100/),
    ]);
  });
  it('NaN, Infinity and strings in number fields', () => {
    for (const field of ['latitude', 'longitude', 'timeZone', 'elevation']) {
      expect(errorsOf({ ...base, [field]: NaN }), field).toHaveLength(1);
      expect(errorsOf({ ...base, [field]: Infinity }), field).toHaveLength(1);
      expect(errorsOf({ ...base, [field]: '3' }), field).toHaveLength(1);
    }
  });
  it('reports every bad field, not just the first', () => {
    expect(errorsOf({ ...base, latitude: 100, longitude: 200, name: 1 })).toHaveLength(3);
  });
  it('rejects non-objects and ignores inherited fields', () => {
    expect(errorsOf(null)).toHaveLength(1);
    expect(errorsOf('site')).toHaveLength(1);
    expect(errorsOf([])).toHaveLength(1);
    const inherited = Object.create({ latitude: 999 }) as object;
    expect(validateSite(inherited)).toEqual({ ok: true, site: base });
  });
});

describe('setSiteSettings (R6.4)', () => {
  it('unchanged values return the same model', () => {
    const m = fixtures.F1();
    expect(setSiteSettings(m, {})).toBe(m);
    expect(setSiteSettings(m, { northAngle: 0 })).toBe(m);
    expect(setSiteSettings(m, { northAngle: 360 })).toBe(m);
    expect(setSiteSettings(m, { site: {} })).toBe(m);
    expect(setSiteSettings(m, { site: { name: null, latitude: null } })).toBe(m);
    expect(setSiteSettings(m, { northAngle: undefined, site: undefined })).toBe(m);
    const set = setSiteSettings(m, { northAngle: 30, site: { name: 'A', elevation: 10 } });
    expect(setSiteSettings(set, { northAngle: 390, site: { name: ' A ', elevation: 10 } })).toBe(
      set,
    );
  });
  it('a change keeps the same rooms array, so surfaces are not recomputed', () => {
    const m = fixtures.F1();
    const before = deriveSurfaces(m);
    const out = setSiteSettings(m, { northAngle: -30, site: { latitude: 39.7, name: 'Denver' } });
    expect(out).not.toBe(m);
    expect(out.rooms).toBe(m.rooms);
    expect(out.northAngle).toBe(330);
    expect(out.site).toEqual({ ...base, name: 'Denver', latitude: 39.7 });
    expect(deriveSurfaces(out)).toBe(before);
    // only the site changed: northAngle is kept
    const siteOnly = setSiteSettings(out, { site: { latitude: null } });
    expect(siteOnly.northAngle).toBe(330);
    expect(siteOnly.site.latitude).toBeNull();
    expect(siteOnly.site.name).toBe('Denver');
    // only the angle changed: the site object is kept
    const angleOnly = setSiteSettings(out, { northAngle: 10 });
    expect(angleOnly.site).toBe(out.site);
  });
  it('does not mutate its input and does not share the caller patch', () => {
    const m = fixtures.F1();
    const patch = { name: 'P' };
    const out = setSiteSettings(m, { site: patch });
    expect(m.site).toEqual(base);
    expect(out.site).not.toBe(patch);
    patch.name = 'changed';
    expect(out.site.name).toBe('P');
  });
  it('validates everything first and throws naming the field', () => {
    const m = fixtures.F1();
    expect(() => setSiteSettings(m, { northAngle: NaN })).toThrow(RangeError);
    expect(() => setSiteSettings(m, { site: { latitude: 90.5 } })).toThrow(/Latitude.*-90 to 90/);
    expect(() => setSiteSettings(m, { northAngle: 10, site: { timeZone: 14.5 } })).toThrow(
      /Time zone/,
    );
    expect(() => setSiteSettings(m, { site: { bogus: 1 } as never })).toThrow(/Unknown site field/);
    expect(() => setSiteSettings(m, { site: { constructor: 1 } as never })).toThrow(
      /Unknown site field/,
    );
    expect(() => setSiteSettings(m, null as never)).toThrow(RangeError);
  });
  it('sameSite compares field by field', () => {
    expect(sameSite({ ...base }, { ...base })).toBe(true);
    expect(sameSite({ ...base }, { ...base, name: 'x' })).toBe(false);
  });
});
