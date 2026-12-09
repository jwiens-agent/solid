// Site and orientation: normalization and validation (PLAN §3.14, R6.4).
// Pure functions. The ranges are EnergyPlus's (IDD), so a later export never rejects
// a value solid accepted.

import { round6 } from './geometry';
import type { Site } from './types';

export const SITE_NAME_MAX = 100;
export const LATITUDE_RANGE = [-90, 90] as const;
export const LONGITUDE_RANGE = [-180, 180] as const;
export const TIME_ZONE_RANGE = [-12, 14] as const;
/** Metres. The upper end is exclusive. */
export const ELEVATION_MIN = -300;
export const ELEVATION_MAX_EXCLUSIVE = 8900;

export const SITE_FIELDS = ['name', 'latitude', 'longitude', 'timeZone', 'elevation'] as const;

export function emptySite(): Site {
  return { name: null, latitude: null, longitude: null, timeZone: null, elevation: null };
}

/**
 * Map any finite angle into [0, 360), rounded to 1e-6 (-30 -> 330, 360 -> 0, 400 -> 40).
 * Throws a RangeError for NaN, Infinity and non-numbers.
 */
export function normalizeNorthAngle(angle: number): number {
  if (typeof angle !== 'number' || !Number.isFinite(angle)) {
    throw new RangeError('North angle must be a finite number of degrees');
  }
  const r = round6(((angle % 360) + 360) % 360);
  // A tiny negative angle rounds up to 360: that is 0.
  return r >= 360 ? 0 : r;
}

export type NorthAngleResult = { ok: true; value: number } | { ok: false; error: string };

export function validateNorthAngle(angle: unknown): NorthAngleResult {
  if (typeof angle !== 'number' || !Number.isFinite(angle)) {
    return { ok: false, error: 'North angle must be a finite number of degrees' };
  }
  return { ok: true, value: normalizeNorthAngle(angle) };
}

export type SiteResult = { ok: true; site: Site } | { ok: false; errors: string[] };

function numberField(
  input: Record<string, unknown>,
  field: 'latitude' | 'longitude' | 'timeZone' | 'elevation',
  label: string,
  rangeText: string,
  inRange: (n: number) => boolean,
  errors: string[],
): number | null {
  const raw = Object.hasOwn(input, field) ? input[field] : null;
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || !inRange(raw)) {
    errors.push(`${label} must be a number from ${rangeText}`);
    return null;
  }
  return raw === 0 ? 0 : raw; // never -0
}

/**
 * Validate and normalize site data (§3.14). `null` and a missing field mean "not set".
 * The name is trimmed (empty becomes null). Returns a fresh Site, or every problem found,
 * each naming its field and range. Never throws.
 */
export function validateSite(input: unknown): SiteResult {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, errors: ['Site must be an object'] };
  }
  const src = input as Record<string, unknown>;
  const errors: string[] = [];

  let name: string | null = null;
  const rawName = Object.hasOwn(src, 'name') ? src.name : null;
  if (rawName !== null && rawName !== undefined) {
    if (typeof rawName !== 'string') {
      errors.push(`Site name must be text of at most ${SITE_NAME_MAX} characters`);
    } else {
      const trimmed = rawName.trim();
      if (trimmed.length > SITE_NAME_MAX) {
        errors.push(`Site name must be at most ${SITE_NAME_MAX} characters`);
      } else {
        name = trimmed === '' ? null : trimmed;
      }
    }
  }

  const latitude = numberField(
    src,
    'latitude',
    'Latitude',
    `${LATITUDE_RANGE[0]} to ${LATITUDE_RANGE[1]} degrees`,
    (n) => n >= LATITUDE_RANGE[0] && n <= LATITUDE_RANGE[1],
    errors,
  );
  const longitude = numberField(
    src,
    'longitude',
    'Longitude',
    `${LONGITUDE_RANGE[0]} to ${LONGITUDE_RANGE[1]} degrees`,
    (n) => n >= LONGITUDE_RANGE[0] && n <= LONGITUDE_RANGE[1],
    errors,
  );
  const timeZone = numberField(
    src,
    'timeZone',
    'Time zone',
    `${TIME_ZONE_RANGE[0]} to ${TIME_ZONE_RANGE[1]} hours from GMT`,
    (n) => n >= TIME_ZONE_RANGE[0] && n <= TIME_ZONE_RANGE[1],
    errors,
  );
  const elevation = numberField(
    src,
    'elevation',
    'Elevation',
    `${ELEVATION_MIN} m to below ${ELEVATION_MAX_EXCLUSIVE} m`,
    (n) => n >= ELEVATION_MIN && n < ELEVATION_MAX_EXCLUSIVE,
    errors,
  );

  if (errors.length > 0) return { ok: false, errors };
  return { ok: true, site: { name, latitude, longitude, timeZone, elevation } };
}

/** Field-by-field equality of two sites. */
export function sameSite(a: Site, b: Site): boolean {
  return SITE_FIELDS.every((f) => Object.is(a[f], b[f]));
}
