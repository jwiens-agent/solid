// The app's gesture policy (PLAN §3.9, R4.4) on top of the generic table in @solid/keymap.
import {
  GestureTable,
  findGestureConflicts,
  formatGestureChord,
  parseGestureChord,
  plainButtons,
  type GestureChord,
} from '@solid/keymap';
import type { UserPrefs } from '../core/state';

export const GESTURES = ['pan', 'orbit', 'zoom'] as const;
export type GestureId = (typeof GESTURES)[number];

/** Built-in defaults (§3.9). R4.3: middle drag pans, Shift+middle orbits. */
export const DEFAULT_GESTURES: Readonly<Record<GestureId, readonly string[]>> = Object.freeze({
  pan: Object.freeze(['Middle']),
  orbit: Object.freeze(['Shift+Middle']),
  zoom: Object.freeze(['Ctrl+Middle']),
});

/** A plain left or right button is for selection and context actions (R4.4). */
export const isReserved: (c: GestureChord) => boolean = plainButtons('left', 'right');

export function isGestureId(id: unknown): id is GestureId {
  return typeof id === 'string' && (GESTURES as readonly string[]).includes(id);
}

function defaultsCopy(): Record<string, string[]> {
  return Object.fromEntries(Object.entries(DEFAULT_GESTURES).map(([k, v]) => [k, [...v]]));
}

/** A fresh, mutable table. Throws on invalid overrides, so validate them first. */
export function buildGestureTable(overrides: Record<string, string[]> = {}): GestureTable {
  return new GestureTable({
    gestures: [...GESTURES],
    defaults: defaultsCopy(),
    overrides,
    isReserved,
  });
}

const memo = new WeakMap<object, GestureTable>();

/**
 * The table for these prefs, built once per prefs object (state is frozen, so the object
 * identity is the cache key). Callers must treat it as read-only: use `buildGestureTable`
 * for a table you want to change.
 */
export function gestureTable(prefs: UserPrefs): GestureTable {
  let table = memo.get(prefs);
  if (!table) {
    table = buildGestureTable(prefs.gestures);
    memo.set(prefs, table);
  }
  return table;
}

export type ChordsCheck = { ok: true; chords: string[] } | { ok: false; message: string };

/** Validates the chord list of one gesture. Returns canonical, de-duplicated text. */
export function checkGestureChords(gesture: unknown, chords: unknown): ChordsCheck {
  if (!isGestureId(gesture)) {
    return { ok: false, message: `Unknown gesture "${String(gesture)}"` };
  }
  if (!Array.isArray(chords)) {
    return { ok: false, message: `The chords for "${gesture}" must be an array` };
  }
  const out: string[] = [];
  for (const text of chords as unknown[]) {
    if (typeof text !== 'string') {
      return { ok: false, message: `A chord for "${gesture}" must be text` };
    }
    let chord: GestureChord;
    try {
      chord = parseGestureChord(text);
    } catch (error) {
      return {
        ok: false,
        message: `Invalid chord for "${gesture}": ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    const formatted = formatGestureChord(chord);
    if (isReserved(chord)) {
      return {
        ok: false,
        message: `"${formatted}" is reserved for selection and context actions and cannot be assigned (R4.4)`,
      };
    }
    if (!out.includes(formatted)) out.push(formatted);
  }
  return { ok: true, chords: out };
}

/** A message when two gestures share a chord, else null. */
export function gestureConflictMessage(overrides: Record<string, string[]>): string | null {
  const conflicts = findGestureConflicts(buildGestureTable(overrides).all());
  const first = conflicts[0];
  if (!first) return null;
  return `"${formatGestureChord(first.chord)}" is already bound to ${first.gestures.join(' and ')}; a chord can belong to one gesture only (R4.4)`;
}

/**
 * The overrides after replacing the chords of one gesture. Only differences from the defaults
 * are kept. Returns a message instead of the overrides when the result is invalid or conflicts.
 */
export function withGesture(
  current: Record<string, string[]>,
  gesture: unknown,
  chords: unknown,
): { ok: true; overrides: Record<string, string[]> } | { ok: false; message: string } {
  const checked = checkGestureChords(gesture, chords);
  if (!checked.ok) return checked;
  const next: Record<string, string[]> = { ...current, [gesture as string]: checked.chords };
  return finishOverrides(next);
}

/** Validates a whole override object (every gesture), rejects conflicts, drops default-equal entries. */
export function finishOverrides(
  value: Record<string, string[]>,
): { ok: true; overrides: Record<string, string[]> } | { ok: false; message: string } {
  const clean: Record<string, string[]> = {};
  for (const [id, chords] of Object.entries(value)) {
    const checked = checkGestureChords(id, chords);
    if (!checked.ok) return checked;
    clean[id] = checked.chords;
  }
  const conflict = gestureConflictMessage(clean);
  if (conflict) return { ok: false, message: conflict };
  return { ok: true, overrides: buildGestureTable(clean).overrides() };
}
