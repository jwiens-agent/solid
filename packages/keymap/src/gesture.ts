/**
 * Mouse gesture bindings (R4.4, D21, PLAN §3.9): a set of modifiers plus one drag button.
 * Separate from the keyboard modules; it knows gesture ids only as strings and has no app policy.
 */

export type MouseButton = 'left' | 'middle' | 'right';

export interface GestureChord {
  button: MouseButton;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

export interface GestureBinding {
  gesture: string;
  chord: GestureChord;
}

/** Gesture id -> formatted chords. An empty array means "unbound". */
export type GestureOverrides = Record<string, string[]>;

/** The subset of MouseEvent / PointerEvent that gestureChordFromEvent reads. */
export interface MouseEventLike {
  button: number;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
}

type Modifier = 'ctrl' | 'alt' | 'shift' | 'meta';

const BUTTONS: ReadonlyMap<string, MouseButton> = new Map<string, MouseButton>([
  ['left', 'left'],
  ['middle', 'middle'],
  ['right', 'right'],
]);
const BUTTON_LABEL: ReadonlyMap<string, string> = new Map([
  ['left', 'Left'],
  ['middle', 'Middle'],
  ['right', 'Right'],
]);
const MODIFIERS: ReadonlyMap<string, Modifier> = new Map<string, Modifier>([
  ['ctrl', 'ctrl'],
  ['control', 'ctrl'],
  ['alt', 'alt'],
  ['option', 'alt'],
  ['opt', 'alt'],
  ['shift', 'shift'],
  ['meta', 'meta'],
  ['cmd', 'meta'],
  ['command', 'meta'],
  ['super', 'meta'],
  ['win', 'meta'],
]);

function copyChord(c: GestureChord): GestureChord {
  return { button: c.button, ctrl: c.ctrl, alt: c.alt, shift: c.shift, meta: c.meta };
}

/** Canonical text: `Ctrl+Alt+Shift+Meta+Left|Middle|Right`. */
export function formatGestureChord(c: GestureChord): string {
  const label = BUTTON_LABEL.get(c.button);
  if (label === undefined) throw new Error(`Unknown mouse button "${String(c.button)}"`);
  const parts: string[] = [];
  if (c.ctrl) parts.push('Ctrl');
  if (c.alt) parts.push('Alt');
  if (c.shift) parts.push('Shift');
  if (c.meta) parts.push('Meta');
  parts.push(label);
  return parts.join('+');
}

/** Parse one gesture chord such as `Shift+Middle`. Case-insensitive. Throws on invalid text. */
export function parseGestureChord(text: string): GestureChord {
  if (typeof text !== 'string') throw new Error('Gesture chord must be a string');
  const raw = text.trim();
  if (raw === '') throw new Error('Empty gesture chord');
  const parts = raw.split('+');
  const c: GestureChord = { button: 'left', ctrl: false, alt: false, shift: false, meta: false };
  let buttonSeen = false;
  for (const [i, part] of parts.entries()) {
    const p = part.trim().toLowerCase();
    if (p === '') throw new Error(`Invalid gesture chord "${text}"`);
    const isLast = i === parts.length - 1;
    const mod = MODIFIERS.get(p);
    const button = BUTTONS.get(p);
    if (!isLast) {
      if (button) throw new Error(`Gesture chord "${text}" has two buttons`);
      if (!mod) throw new Error(`Unknown modifier "${part}" in "${text}"`);
      if (c[mod]) throw new Error(`Duplicate modifier "${part}" in "${text}"`);
      c[mod] = true;
    } else {
      if (mod) throw new Error(`Gesture chord "${text}" has no button`);
      if (!button) throw new Error(`Unknown mouse button "${part}" in "${text}"`);
      c.button = button;
      buttonSeen = true;
    }
  }
  if (!buttonSeen) throw new Error(`Gesture chord "${text}" has no button`);
  return c;
}

/** Button 0 is left, 1 middle, 2 right. Back/forward (3, 4) and anything else give null. */
export function gestureChordFromEvent(e: MouseEventLike): GestureChord | null {
  const button: MouseButton | null =
    e.button === 0 ? 'left' : e.button === 1 ? 'middle' : e.button === 2 ? 'right' : null;
  if (button === null) return null;
  return {
    button,
    ctrl: !!e.ctrlKey,
    alt: !!e.altKey,
    shift: !!e.shiftKey,
    meta: !!e.metaKey,
  };
}

/** A predicate that is true for the given buttons with no modifier. */
export function plainButtons(...buttons: MouseButton[]): (c: GestureChord) => boolean {
  const set = new Set<MouseButton>(buttons);
  return (c) => set.has(c.button) && !c.ctrl && !c.alt && !c.shift && !c.meta;
}

export interface GestureTableOptions {
  /** Every gesture id the table knows. */
  gestures: string[];
  /** Default chords per gesture (formatted text). Missing gestures have no default. */
  defaults: Record<string, string[]>;
  overrides?: GestureOverrides;
  /** App policy: chords that cannot be assigned. Nothing is reserved when omitted. */
  isReserved?: (c: GestureChord) => boolean;
}

export type GestureCheck = { ok: true } | { ok: false; reason: 'reserved' | 'unknown-gesture' };

function uniqueFormatted(chords: GestureChord[]): GestureChord[] {
  const seen = new Set<string>();
  const out: GestureChord[] = [];
  for (const c of chords) {
    const key = formatGestureChord(c);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(copyChord(c));
    }
  }
  return out;
}

function sameChordList(a: GestureChord[], b: GestureChord[]): boolean {
  if (a.length !== b.length) return false;
  const fb = new Set(b.map(formatGestureChord));
  return a.map(formatGestureChord).every((f) => fb.has(f));
}

export class GestureTable {
  private readonly ids: readonly string[];
  private readonly idSet: ReadonlySet<string>;
  private readonly defaults = new Map<string, GestureChord[]>();
  private readonly custom = new Map<string, GestureChord[]>();
  private readonly isReserved: (c: GestureChord) => boolean;

  constructor(opts: GestureTableOptions) {
    if (!Array.isArray(opts.gestures)) throw new Error('gestures must be an array');
    for (const id of opts.gestures) {
      if (typeof id !== 'string' || id === '') {
        throw new Error(`Invalid gesture id "${String(id)}"`);
      }
    }
    this.ids = [...opts.gestures];
    this.idSet = new Set(this.ids);
    if (this.idSet.size !== this.ids.length) throw new Error('Duplicate gesture id');
    this.isReserved = opts.isReserved ?? (() => false);

    for (const [id, texts] of Object.entries(opts.defaults ?? {})) {
      if (!this.idSet.has(id)) throw new Error(`Default for unknown gesture "${id}"`);
      this.defaults.set(id, this.parseList(id, texts, 'default'));
    }
    if (opts.overrides !== undefined) {
      // Validate everything first; only then touch state.
      const parsed = parseGestureOverrides(opts.overrides, this.ids);
      const staged = Object.entries(parsed).map(
        ([id, texts]) => [id, this.parseList(id, texts, 'override')] as const,
      );
      for (const [id, chords] of staged) this.store(id, chords);
    }
  }

  private parseList(id: string, texts: unknown, what: string): GestureChord[] {
    if (!Array.isArray(texts)) throw new Error(`The ${what} for "${id}" must be an array`);
    const chords = texts.map((t: unknown) => parseGestureChord(t as string));
    for (const c of chords) {
      if (this.isReserved(c)) {
        throw new Error(`The ${what} for "${id}" uses reserved chord "${formatGestureChord(c)}"`);
      }
    }
    return uniqueFormatted(chords);
  }

  /** Keep an override only when it differs from the default. */
  private store(id: string, chords: GestureChord[]): void {
    if (sameChordList(chords, this.defaults.get(id) ?? [])) this.custom.delete(id);
    else this.custom.set(id, chords);
  }

  private effective(id: string): GestureChord[] {
    return this.custom.get(id) ?? this.defaults.get(id) ?? [];
  }

  /** Every binding, in gesture order. Returns copies. */
  all(): GestureBinding[] {
    const out: GestureBinding[] = [];
    for (const gesture of this.ids) {
      for (const chord of this.effective(gesture)) out.push({ gesture, chord: copyChord(chord) });
    }
    return out;
  }

  /** The chords of one gesture (empty for unbound or unknown). Returns copies. */
  forGesture(id: string): GestureChord[] {
    return this.effective(id).map(copyChord);
  }

  /** The gesture bound to a chord, or null. If two gestures share it, the earlier one wins. */
  gestureFor(chord: GestureChord): string | null {
    const key = formatGestureChord(chord);
    for (const id of this.ids) {
      if (this.effective(id).some((c) => formatGestureChord(c) === key)) return id;
    }
    return null;
  }

  check(id: string, chord: GestureChord): GestureCheck {
    if (!this.idSet.has(id)) return { ok: false, reason: 'unknown-gesture' };
    if (this.isReserved(chord)) return { ok: false, reason: 'reserved' };
    return { ok: true };
  }

  /** Replace a gesture's chords. Throws, and changes nothing, on an unknown gesture or reserved chord. */
  set(id: string, chords: GestureChord[]): void {
    if (!Array.isArray(chords)) throw new Error('chords must be an array');
    const copies = chords.map((c) => {
      const copy = copyChord(c);
      formatGestureChord(copy); // validates the button
      return copy;
    });
    if (!this.idSet.has(id)) throw new Error(`Unknown gesture "${id}"`);
    for (const c of copies) {
      if (!this.check(id, c).ok) {
        throw new Error(`Chord "${formatGestureChord(c)}" is reserved and cannot be assigned`);
      }
    }
    this.store(id, uniqueFormatted(copies));
  }

  /** Back to the defaults, for one gesture or all of them. */
  reset(id?: string): void {
    if (id === undefined) {
      this.custom.clear();
      return;
    }
    if (!this.idSet.has(id)) throw new Error(`Unknown gesture "${id}"`);
    this.custom.delete(id);
  }

  /** Only the differences from the defaults, as formatted text. A fresh object each call. */
  overrides(): GestureOverrides {
    return Object.fromEntries(
      this.ids
        .filter((id) => this.custom.has(id))
        .map((id) => [id, this.custom.get(id)!.map(formatGestureChord)]),
    );
  }
}

/** Chords bound to two or more different gestures. One gesture bound twice is not a conflict. */
export function findGestureConflicts(
  bindings: GestureBinding[],
): { chord: GestureChord; gestures: string[] }[] {
  const groups = new Map<string, { chord: GestureChord; gestures: string[] }>();
  for (const b of bindings) {
    const key = formatGestureChord(b.chord);
    let g = groups.get(key);
    if (!g) {
      g = { chord: copyChord(b.chord), gestures: [] };
      groups.set(key, g);
    }
    if (!g.gestures.includes(b.gesture)) g.gestures.push(b.gesture);
  }
  return [...groups.values()].filter((g) => g.gestures.length > 1);
}

/** Validate stored overrides. Returns a fresh object with canonical chord text. */
export function parseGestureOverrides(
  value: unknown,
  gestures: readonly string[],
): GestureOverrides {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Gesture overrides must be an object');
  }
  const known = new Set(gestures);
  const entries: [string, string[]][] = [];
  for (const [id, list] of Object.entries(value)) {
    if (!known.has(id)) throw new Error(`Unknown gesture "${id}" in gesture overrides`);
    if (!Array.isArray(list)) throw new Error(`Overrides for "${id}" must be an array of chords`);
    const texts = list.map((t: unknown) => {
      if (typeof t !== 'string') throw new Error(`Chord for "${id}" must be a string`);
      try {
        return formatGestureChord(parseGestureChord(t));
      } catch (error) {
        throw new Error(
          `Invalid chord for "${id}": ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }
    });
    entries.push([id, [...new Set(texts)]]);
  }
  return Object.fromEntries(entries);
}
