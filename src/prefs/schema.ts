// The `solid-prefs` v1 format (PLAN §3.11): defaults, parsePrefs and serializePrefs.
// Nothing here throws: any problem gives defaults and a message.
import { defaultPrefs, type UserPrefs } from '../core/state';
import {
  checkGestureChords,
  defaultDrawOnGroundConflict,
  finishOverrides,
  isGestureId,
} from './gestures';

export const PREFS_FORMAT = 'solid-prefs';
export const PREFS_VERSION = 1;

export interface ParsedPrefs {
  prefs: UserPrefs;
  /** One message per problem. Empty when the input was clean (or absent). */
  problems: string[];
}

/** Built-in defaults: IP, 1 ft, snap on, no gesture overrides. A fresh object each call. */
export function builtInPrefs(): UserPrefs {
  return defaultPrefs();
}

/** A grid size is a finite number above 0 (metres). */
export function isValidGridSize(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function has(o: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, key);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function allDefaults(problem: string): ParsedPrefs {
  return { prefs: builtInPrefs(), problems: [problem] };
}

function parseGestures(value: unknown, problems: string[]): Record<string, string[]> {
  if (!isObject(value)) {
    problems.push('Preferences: "gestures" must be an object; using the default gestures.');
    return {};
  }
  const kept: Record<string, string[]> = {};
  for (const [id, chords] of Object.entries(value)) {
    if (!isGestureId(id)) {
      problems.push(`Preferences: unknown gesture "${id}" ignored.`);
      continue;
    }
    const checked = checkGestureChords(id, chords);
    if (!checked.ok) {
      problems.push(`Preferences: ${checked.message}; using the default for "${id}".`);
      continue;
    }
    kept[id] = checked.chords;
  }
  const finished = finishOverrides(kept);
  if (!finished.ok) {
    // Stored before T24: a camera gesture on the default drawOnGround chord (Q19, D46). Keep the
    // user's overrides and leave drawOnGround unbound. Nothing is written back on load.
    const hit = defaultDrawOnGroundConflict(kept);
    const rescued = hit ? finishOverrides({ ...kept, drawOnGround: [] }) : null;
    if (hit && rescued?.ok) {
      problems.push(
        `Preferences: "${hit.chord}" is bound to ${hit.gesture}, so "Draw box on the ground" has no chord now. Pick one in Preferences.`,
      );
      return rescued.overrides;
    }
    problems.push(`Preferences: ${finished.message}; using the default gestures.`);
    return {};
  }
  return finished.overrides;
}

/**
 * Reads the stored text. `null` (nothing stored) gives the defaults with no problem. Missing
 * fields take their defaults silently, unknown keys are ignored, invalid fields take their
 * default with a message. A wrong format, a version other than 1 or bad JSON gives all defaults.
 */
export function parsePrefs(text: string | null): ParsedPrefs {
  if (text === null) return { prefs: builtInPrefs(), problems: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return allDefaults('Preferences could not be read (bad JSON); using the defaults.');
  }
  if (!isObject(raw)) {
    return allDefaults('Preferences have the wrong shape; using the defaults.');
  }
  if (raw.format !== PREFS_FORMAT) {
    return allDefaults('Preferences have the wrong format; using the defaults.');
  }
  if (raw.version !== PREFS_VERSION) {
    const v = typeof raw.version === 'number' && raw.version > PREFS_VERSION;
    return allDefaults(
      v
        ? 'Preferences were saved by a newer version of Solid; using the defaults.'
        : 'Preferences have an unsupported version; using the defaults.',
    );
  }
  const prefs = builtInPrefs();
  const problems: string[] = [];
  if (has(raw, 'units')) {
    if (raw.units === 'IP' || raw.units === 'SI') prefs.units = raw.units;
    else problems.push('Preferences: units must be "IP" or "SI"; using the default.');
  }
  if (has(raw, 'gridSize')) {
    const g = raw.gridSize;
    if (isValidGridSize(g)) prefs.gridSize = g;
    else problems.push('Preferences: grid size must be a number above 0; using the default.');
  }
  if (has(raw, 'snap')) {
    if (typeof raw.snap === 'boolean') prefs.snap = raw.snap;
    else problems.push('Preferences: snap must be true or false; using the default.');
  }
  if (has(raw, 'gestures')) prefs.gestures = parseGestures(raw.gestures, problems);
  return { prefs, problems };
}

/** The stored text for these prefs. Copies what it reads; unknown fields are not written. */
export function serializePrefs(prefs: UserPrefs): string {
  return JSON.stringify({
    format: PREFS_FORMAT,
    version: PREFS_VERSION,
    units: prefs.units,
    gridSize: prefs.gridSize,
    snap: prefs.snap,
    gestures: Object.fromEntries(
      Object.entries(prefs.gestures).map(([id, chords]) => [id, [...chords]]),
    ),
  });
}
