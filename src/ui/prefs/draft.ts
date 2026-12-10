// The Preferences dialog's draft: what the fields hold before Save. Pure functions, so the
// rules (grid parsing, chord conflicts, the apply arguments) are tested without a browser.
import {
  formatGestureChord,
  gestureChordFromEvent,
  parseGestureChord,
  type GestureChord,
} from '@solid/keymap';
import { formatLength, parseLength, type UnitSystem } from '../../model/units';
import type { AppState } from '../../core/state';
import {
  DRAW_ON_GROUND_MESSAGE,
  GESTURES,
  gestureTable,
  isDrawOnGroundChord,
  isReserved,
  type GestureId,
} from '../../prefs/gestures';

export type Units = 'IP' | 'SI';

export interface Draft {
  units: Units;
  /** What the grid field shows. */
  gridText: string;
  /** The grid size in metres the text stands for, or null while the text is not a length. */
  gridMetres: number | null;
  snap: boolean;
  /** The chords of every gesture (formatted text); empty means unbound. */
  gestures: Record<GestureId, string[]>;
}

export const toSystem = (u: Units): UnitSystem => (u === 'IP' ? 'ip' : 'si');

/** The draft a freshly opened dialog starts from: the project's current settings. */
export function draftFromState(state: AppState): Draft {
  const { units, gridSize, snap } = state.project.settings;
  const table = gestureTable(state.prefs);
  const gestures = {} as Record<GestureId, string[]>;
  for (const id of GESTURES) gestures[id] = table.forGesture(id).map(formatGestureChord);
  return {
    units,
    gridText: formatLength(gridSize, toSystem(units)),
    gridMetres: gridSize,
    snap,
    gestures,
  };
}

export function withGridText(d: Draft, text: string): Draft {
  const parsed = parseLength(text, toSystem(d.units));
  return {
    ...d,
    gridText: text,
    gridMetres: parsed.ok && parsed.metres > 0 ? parsed.metres : null,
  };
}

/** Switching units rewrites the grid text in the new units (the size itself is unchanged). */
export function withUnits(d: Draft, units: Units): Draft {
  if (units === d.units) return d;
  const gridText = d.gridMetres === null ? d.gridText : formatLength(d.gridMetres, toSystem(units));
  const next = { ...d, units, gridText };
  return d.gridMetres === null ? withGridText(next, gridText) : next;
}

export type ChipResult = { ok: true; draft: Draft } | { ok: false; message: string };

/** What a mouse press in the capture area means as a chord, or why it is refused. */
export function chordFromPress(
  e: {
    button: number;
    ctrlKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    metaKey: boolean;
  },
  gesture?: GestureId,
): { ok: true; chord: GestureChord } | { ok: false; message: string } {
  const chord = gestureChordFromEvent(e);
  if (chord === null) return { ok: false, message: 'That mouse button cannot be used.' };
  if (gesture === 'drawOnGround' && !isDrawOnGroundChord(chord)) {
    return { ok: false, message: DRAW_ON_GROUND_MESSAGE };
  }
  if (isReserved(chord)) {
    return {
      ok: false,
      message: `Plain left and right clicks are reserved for selecting and for menus. ${formatGestureChord(chord)} cannot be used: hold Ctrl, Alt, Shift or Meta, or use the middle button.`,
    };
  }
  return { ok: true, chord };
}

export function addChord(d: Draft, gesture: GestureId, chord: GestureChord): Draft {
  const text = formatGestureChord(chord);
  if (d.gestures[gesture].includes(text)) return d;
  return { ...d, gestures: { ...d.gestures, [gesture]: [...d.gestures[gesture], text] } };
}

export function removeChord(d: Draft, gesture: GestureId, text: string): Draft {
  return {
    ...d,
    gestures: { ...d.gestures, [gesture]: d.gestures[gesture].filter((c) => c !== text) },
  };
}

export function resetGestures(d: Draft, defaults: Draft['gestures']): Draft {
  const gestures = {} as Draft['gestures'];
  for (const id of GESTURES) gestures[id] = [...defaults[id]];
  return { ...d, gestures };
}

/** Chord text -> the gestures that hold it, for chords held by two or more (R4.4). */
export function conflicts(d: Draft): Map<string, GestureId[]> {
  const holders = new Map<string, GestureId[]>();
  for (const id of GESTURES) {
    for (const text of d.gestures[id]) {
      const key = formatGestureChord(parseGestureChord(text));
      holders.set(key, [...(holders.get(key) ?? []), id]);
    }
  }
  for (const [key, ids] of [...holders]) if (ids.length < 2) holders.delete(key);
  return holders;
}

/** The gestures that share a chord with another one. */
export function conflictedGestures(d: Draft): Set<GestureId> {
  return new Set([...conflicts(d).values()].flat());
}

export function gridError(d: Draft): string | null {
  return d.gridMetres === null ? 'Enter a length above 0, for example 1 ft or 0.5 m.' : null;
}

export function canSave(d: Draft): boolean {
  return gridError(d) === null && conflicts(d).size === 0;
}

/** The arguments for `prefs.apply`. Call only when `canSave`. */
export function applyArgs(d: Draft): {
  units: Units;
  gridSize: number;
  snap: boolean;
  gestures: Record<string, string[]>;
} {
  return {
    units: d.units,
    gridSize: d.gridMetres ?? 0,
    snap: d.snap,
    gestures: Object.fromEntries(GESTURES.map((id) => [id, [...d.gestures[id]]])),
  };
}
