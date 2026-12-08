import {
  type Chord,
  chordEquals,
  formatChord,
  hasModifier,
  isLetterOrDigit,
  isNamedKey,
  isValidKey,
  parseChord,
} from './chord.js';

export type Sequence = Chord[];
export type Kind = 'modifier' | 'combo' | 'single';

/**
 * Classify a sequence (R3.2, R3.3):
 * - modifier: one chord, at least one modifier, letter or digit;
 * - combo: one or more unmodified letters or digits;
 * - single: one chord of a named key, with or without modifiers.
 */
export function classify(seq: Sequence): { kind: Kind } | { error: string } {
  if (seq.length === 0) return { error: 'Empty sequence' };
  for (const c of seq) {
    if (!isValidKey(c.key)) return { error: `Unsupported key "${c.key}"` };
  }
  if (seq.length === 1) {
    const c = seq[0]!;
    if (isNamedKey(c.key)) return { kind: 'single' };
    return hasModifier(c) ? { kind: 'modifier' } : { kind: 'combo' };
  }
  for (const c of seq) {
    if (!isLetterOrDigit(c.key))
      return { error: 'A multi-key shortcut may only contain letters and digits' };
    if (hasModifier(c)) return { error: 'A multi-key shortcut cannot contain a modifier' };
  }
  return { kind: 'combo' };
}

/** Parse `Ctrl+Shift+Z`, `s r` or `Shift+ArrowUp`. Throws on invalid text or an invalid shortcut. */
export function parseSequence(text: string): Sequence {
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w !== '');
  if (words.length === 0) throw new Error('Empty sequence');
  const seq = words.map(parseChord);
  const r = classify(seq);
  if ('error' in r) throw new Error(`${r.error}: "${text}"`);
  return seq;
}

/** Canonical text, the inverse of parseSequence. */
export function formatSequence(seq: Sequence): string {
  return seq.map(formatChord).join(' ');
}

export function sequenceEquals(a: Sequence, b: Sequence): boolean {
  return a.length === b.length && a.every((c, i) => chordEquals(c, b[i]!));
}
