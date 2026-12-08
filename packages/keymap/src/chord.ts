/** Named (non letter/digit) keys a chord may use. */
export const NAMED_KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Escape',
  'Enter',
  'Backspace',
  'Delete',
  'Tab',
  'Space',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Insert',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
] as const;

export type NamedKey = (typeof NAMED_KEYS)[number];

export interface Chord {
  /** 'a'-'z', '0'-'9' or a NamedKey. */
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

/** The subset of KeyboardEvent that chordFromEvent reads. */
export interface KeyboardEventLike {
  code?: string;
  key?: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
}

const NAMED_SET: ReadonlySet<string> = new Set(NAMED_KEYS);

export function isNamedKey(key: string): key is NamedKey {
  return NAMED_SET.has(key);
}

export function isLetterOrDigit(key: string): boolean {
  return /^[a-z0-9]$/.test(key);
}

export function isValidKey(key: string): boolean {
  return isLetterOrDigit(key) || isNamedKey(key);
}

/** Map an event's `key` value to a NamedKey, or null. */
function namedFromKey(key: string): NamedKey | null {
  if (key === ' ' || key === 'Spacebar') return 'Space';
  if (key === 'Esc') return 'Escape';
  if (key === 'Del') return 'Delete';
  if (key === 'Up') return 'ArrowUp';
  if (key === 'Down') return 'ArrowDown';
  if (key === 'Left') return 'ArrowLeft';
  if (key === 'Right') return 'ArrowRight';
  return isNamedKey(key) ? key : null;
}

/**
 * Convert a keyboard event to a chord. Letters and digits come from `code` (D6), so Shift and
 * macOS Option do not change them. Named keys come from `key`, falling back to `code`.
 * Returns null for bare modifier presses and unsupported keys.
 */
export function chordFromEvent(e: KeyboardEventLike): Chord | null {
  const code = e.code ?? '';
  const letter = /^Key([A-Z])$/.exec(code);
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  const isNumpad = code.startsWith('Numpad');
  // NumLock off: a numpad digit key reports a named key (End, ArrowDown, Home...), which wins.
  const key: string | null = letter
    ? letter[1]!.toLowerCase()
    : digit
      ? ((isNumpad ? namedFromKey(e.key ?? '') : null) ?? digit[1]!)
      : (namedFromKey(e.key ?? '') ?? namedFromKey(code));
  if (key === null) return null;
  return {
    key,
    ctrl: !!e.ctrlKey,
    alt: !!e.altKey,
    shift: !!e.shiftKey,
    meta: !!e.metaKey,
  };
}

export function chordEquals(a: Chord, b: Chord): boolean {
  return (
    a.key === b.key &&
    a.ctrl === b.ctrl &&
    a.alt === b.alt &&
    a.shift === b.shift &&
    a.meta === b.meta
  );
}

export function hasModifier(c: Chord): boolean {
  return c.ctrl || c.alt || c.shift || c.meta;
}

/** Canonical text: `Ctrl+Alt+Shift+Meta+key`. */
export function formatChord(c: Chord): string {
  const parts: string[] = [];
  if (c.ctrl) parts.push('Ctrl');
  if (c.alt) parts.push('Alt');
  if (c.shift) parts.push('Shift');
  if (c.meta) parts.push('Meta');
  parts.push(c.key);
  return parts.join('+');
}

const MODIFIER_ALIASES = new Map<string, 'ctrl' | 'alt' | 'shift' | 'meta'>(
  Object.entries({
    ctrl: 'ctrl',
    control: 'ctrl',
    alt: 'alt',
    option: 'alt',
    opt: 'alt',
    shift: 'shift',
    meta: 'meta',
    cmd: 'meta',
    command: 'meta',
    super: 'meta',
    win: 'meta',
  } as const),
);

const NAMED_LOWER = new Map<string, NamedKey>(NAMED_KEYS.map((k) => [k.toLowerCase(), k]));
NAMED_LOWER.set('esc', 'Escape');
NAMED_LOWER.set('del', 'Delete');
NAMED_LOWER.set('return', 'Enter');
NAMED_LOWER.set('pgup', 'PageUp');
NAMED_LOWER.set('pgdn', 'PageDown');

/** Parse one chord such as `Ctrl+Shift+Z`. Case-insensitive. Throws on invalid text. */
export function parseChord(text: string): Chord {
  const raw = text.trim();
  if (raw === '') throw new Error('Empty chord');
  const parts = raw.split('+');
  const c: Chord = { key: '', ctrl: false, alt: false, shift: false, meta: false };
  let keySeen = false;
  for (const [i, part] of parts.entries()) {
    const p = part.trim().toLowerCase();
    if (p === '') throw new Error(`Invalid chord "${text}"`);
    const mod = MODIFIER_ALIASES.get(p);
    if (i < parts.length - 1) {
      if (!mod) throw new Error(`Unknown modifier "${part}" in "${text}"`);
      if (c[mod]) throw new Error(`Duplicate modifier "${part}" in "${text}"`);
      c[mod] = true;
    } else {
      if (mod) throw new Error(`Chord "${text}" has no key`);
      const named = NAMED_LOWER.get(p);
      if (named) c.key = named;
      else if (isLetterOrDigit(p)) c.key = p;
      else throw new Error(`Unsupported key "${part}" in "${text}"`);
      keySeen = true;
    }
  }
  if (!keySeen) throw new Error(`Chord "${text}" has no key`);
  return c;
}
