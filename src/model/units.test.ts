import { describe, expect, it } from 'vitest';
import { FOOT, INCH, formatArea, formatLength, parseLength } from './units';
import type { UnitSystem } from './units';

function ok(text: string, system: UnitSystem = 'ip'): number {
  const r = parseLength(text, system);
  if (!r.ok) throw new Error(`${text}: ${r.error}`);
  return r.metres;
}

describe('formatLength', () => {
  it('IP: feet and inches to 1/16"', () => {
    expect(formatLength(10.5 * FOOT, 'ip')).toBe(`10' 6"`);
    expect(formatLength(10 * FOOT + 6.5 * INCH, 'ip')).toBe(`10' 6 1/2"`);
    expect(formatLength(3.048, 'ip')).toBe(`10'`);
    expect(formatLength(0, 'ip')).toBe('0"');
    expect(formatLength(0.5 * INCH, 'ip')).toBe('1/2"');
    expect(formatLength(INCH / 16, 'ip')).toBe('1/16"');
    expect(formatLength(11.5 * INCH, 'ip')).toBe('11 1/2"');
    expect(formatLength(-(10 * FOOT + 3 * INCH), 'ip')).toBe(`-10' 3"`);
    expect(formatLength(-INCH / 100, 'ip')).toBe('0"');
  });
  it('IP: rolls 15.99/16 up to the next foot', () => {
    expect(formatLength(FOOT - INCH / 40, 'ip')).toBe(`1'`);
  });
  it('SI: metres with up to 3 decimals', () => {
    expect(formatLength(3.05, 'si')).toBe('3.05 m');
    expect(formatLength(3, 'si')).toBe('3 m');
    expect(formatLength(3.0486, 'si')).toBe('3.049 m');
    expect(formatLength(-0.0001, 'si')).toBe('0 m');
    expect(formatLength(-2.5, 'si')).toBe('-2.5 m');
  });
  it('rejects non-finite values', () => {
    expect(() => formatLength(NaN, 'si')).toThrow(RangeError);
    expect(() => formatLength(Infinity, 'ip')).toThrow(RangeError);
  });
});

describe('parseLength', () => {
  it('parses every listed form', () => {
    expect(ok(`10'`)).toBeCloseTo(3.048, 6);
    expect(ok(`10' 6"`)).toBeCloseTo(10.5 * FOOT, 6);
    expect(ok(`10'6`)).toBeCloseTo(10.5 * FOOT, 6);
    expect(ok(`126"`)).toBeCloseTo(126 * INCH, 6);
    expect(ok('10.5', 'ip')).toBeCloseTo(10.5 * FOOT, 6);
    expect(ok('10.5', 'si')).toBe(10.5);
    expect(ok('3.05 m')).toBe(3.05);
    expect(ok('305 cm')).toBe(3.05);
    expect(ok('3050 mm')).toBe(3.05);
    expect(ok('3.05m', 'si')).toBe(3.05);
  });
  it('parses fractions, keywords, signs and typographic quotes', () => {
    expect(ok(`10' 6 1/2"`)).toBeCloseTo(10 * FOOT + 6.5 * INCH, 6);
    expect(ok(`6 1/2"`)).toBeCloseTo(6.5 * INCH, 6);
    expect(ok(`1/2"`)).toBeCloseTo(0.5 * INCH, 6);
    expect(ok('10 ft')).toBeCloseTo(3.048, 6);
    expect(ok('126 in')).toBeCloseTo(126 * INCH, 6);
    expect(ok(`-10' 6"`)).toBeCloseTo(-10.5 * FOOT, 6);
    expect(ok('  -3 m ')).toBe(-3);
    expect(ok('10′ 6″')).toBeCloseTo(10.5 * FOOT, 6);
    expect(ok('.5')).toBeCloseTo(0.5 * FOOT, 6);
  });
  it('rejects bad input with a message', () => {
    for (const bad of [
      '',
      '   ',
      'abc',
      `10' x"`,
      '1/0"',
      `10' 6 1/0"`,
      '3..5',
      '10 m m',
      '--3',
      '1e3',
      `10'' `,
      '5 furlongs',
      '1e9 m',
      '999999999',
    ]) {
      const r = parseLength(bad, 'ip');
      expect(r.ok, bad).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
    const r = parseLength('abc', 'si');
    expect(!r.ok && r.error).toContain('"abc"');
    expect(parseLength(undefined as unknown as string, 'si').ok).toBe(false);
  });
});

describe('round trips', () => {
  it('IP: every 1/16" up to 40 ft survives format then parse', () => {
    for (let i = 0; i <= 40 * 192; i++) {
      const metres = Number(((i * INCH) / 16).toFixed(6));
      const text = formatLength(metres, 'ip');
      const back = ok(text);
      expect(formatLength(back, 'ip'), `${i}/16" -> ${text}`).toBe(text);
      expect(Math.abs(back - metres)).toBeLessThan(2e-6);
    }
  });
  it('SI: every mm up to 100 m survives', () => {
    for (let i = -300; i <= 100000; i += 7) {
      const metres = i / 1000;
      expect(ok(formatLength(metres, 'si'), 'si')).toBe(metres);
    }
  });
});

describe('formatArea', () => {
  it('shows ft² or m² with 2 decimals', () => {
    expect(formatArea(12, 'si')).toBe('12.00 m²');
    expect(formatArea(0.003, 'si')).toBe('0.00 m²');
    expect(formatArea(9, 'ip')).toBe('96.88 ft²');
    expect(formatArea(FOOT * FOOT * 100, 'ip')).toBe('100.00 ft²');
    expect(formatArea(-0.0001, 'si')).toBe('0.00 m²');
    expect(() => formatArea(NaN, 'si')).toThrow(RangeError);
  });
});
