// Units: format and parse lengths and areas (PLAN §3.5, R6.1). SI is stored.

import { round6 } from './geometry';

export type UnitSystem = 'ip' | 'si';

export const FOOT = 0.3048;
export const INCH = 0.0254;
const SQ_FOOT = FOOT * FOOT;
const MAX_ABS_METRES = 1e6;

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function assertFinite(value: number): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError('Value must be a finite number');
  }
}

/**
 * Format a length. IP: feet and inches to the nearest 1/16", e.g. `10' 6 1/2"`.
 * SI: metres with up to 3 decimals, e.g. `3.05 m`.
 */
export function formatLength(metres: number, system: UnitSystem): string {
  assertFinite(metres);
  if (system === 'si') {
    const text = String(Number(metres.toFixed(3)) + 0);
    return `${text === '-0' ? '0' : text} m`;
  }
  const sixteenths = Math.round((Math.abs(metres) / INCH) * 16);
  const sign = metres < 0 && sixteenths > 0 ? '-' : '';
  const feet = Math.floor(sixteenths / 192);
  const rem = sixteenths % 192;
  const whole = Math.floor(rem / 16);
  const frac = rem % 16;
  let inches = '';
  if (frac > 0) {
    const g = gcd(frac, 16);
    const fr = `${frac / g}/${16 / g}`;
    inches = whole > 0 ? `${whole} ${fr}"` : `${fr}"`;
  } else if (whole > 0) {
    inches = `${whole}"`;
  }
  if (feet > 0) return `${sign}${feet}'${inches ? ` ${inches}` : ''}`;
  return `${sign}${inches || '0"'}`;
}

/** Format an area in m² (SI) or ft² (IP) with 2 decimals. */
export function formatArea(squareMetres: number, system: UnitSystem): string {
  assertFinite(squareMetres);
  const value = system === 'si' ? squareMetres : squareMetres / SQ_FOOT;
  const text = value.toFixed(2);
  return `${text === '-0.00' ? '0.00' : text} ${system === 'si' ? 'm²' : 'ft²'}`;
}

export type ParseResult = { ok: true; metres: number } | { ok: false; error: string };

const NUM = String.raw`(?:\d+\.?\d*|\.\d+)`;
const FRACTION = String.raw`(\d+)\s*\/\s*(\d+)`;
const METRIC = new RegExp(String.raw`^(${NUM})\s*(mm|cm|m)$`);
const FEET_INCHES = new RegExp(String.raw`^(${NUM})\s*(?:'|ft|feet|foot)\s*(.*)$`);
const INCHES_ONLY = /^(.*?)\s*(?:"|in|inch|inches)$/;
const BARE = new RegExp(String.raw`^(${NUM})$`);
const INCH_VALUE = new RegExp(String.raw`^(?:(${NUM})(?:\s+${FRACTION})?|${FRACTION})$`);

function fail(input: string): ParseResult {
  return {
    ok: false,
    error: `Cannot read "${input.trim()}" as a length. Try 10' 6", 126", 10.5, 3.05 m, 305 cm or 3050 mm.`,
  };
}

/** Parse the inches part (`6`, `6.5`, `6 1/2`, `1/2`); null when invalid. */
function parseInches(text: string): number | null {
  const m = INCH_VALUE.exec(text.trim());
  if (!m) return null;
  if (m[4] !== undefined) {
    const d = Number(m[5]);
    return d === 0 ? null : Number(m[4]) / d;
  }
  let value = Number(m[1]);
  if (m[2] !== undefined) {
    const d = Number(m[3]);
    if (d === 0) return null;
    value += Number(m[2]) / d;
  }
  return value;
}

/**
 * Parse a length typed by the user. A bare number is in the current unit
 * (feet in IP, metres in SI). Accepts `10'`, `10' 6"`, `10'6`, `10' 6 1/2"`,
 * `126"`, `10.5`, `3.05 m`, `305 cm` and `3050 mm`. A leading minus is allowed.
 * The result is in metres, rounded to 1e-6.
 */
export function parseLength(input: string, system: UnitSystem): ParseResult {
  if (typeof input !== 'string') return { ok: false, error: 'Enter a length.' };
  let text = input.trim().toLowerCase().replace(/[′’‘]/g, "'").replace(/[″”“]/g, '"');
  if (text === '') return { ok: false, error: 'Enter a length.' };
  let sign = 1;
  if (text[0] === '-' || text[0] === '+') {
    sign = text[0] === '-' ? -1 : 1;
    text = text.slice(1).trim();
  }
  let metres: number | null = null;
  let m = METRIC.exec(text);
  if (m) {
    const factor = m[2] === 'mm' ? 0.001 : m[2] === 'cm' ? 0.01 : 1;
    metres = Number(m[1]) * factor;
  } else if ((m = FEET_INCHES.exec(text))) {
    const rest = (m[2] ?? '').trim();
    let inches = 0;
    if (rest !== '') {
      const parsed = parseInches(rest.replace(/\s*(?:"|in|inch|inches)$/, ''));
      if (parsed === null) return fail(input);
      inches = parsed;
    }
    metres = Number(m[1]) * FOOT + inches * INCH;
  } else if ((m = INCHES_ONLY.exec(text))) {
    const parsed = parseInches(m[1] ?? '');
    if (parsed === null) return fail(input);
    metres = parsed * INCH;
  } else if ((m = BARE.exec(text))) {
    metres = Number(m[1]) * (system === 'ip' ? FOOT : 1);
  }
  if (metres === null || !Number.isFinite(metres)) return fail(input);
  if (metres > MAX_ABS_METRES) return { ok: false, error: `"${input.trim()}" is too large.` };
  return { ok: true, metres: round6(sign * metres) };
}
