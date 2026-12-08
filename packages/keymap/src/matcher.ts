import { isLetterOrDigit, isNamedKey, type Chord } from './chord.js';
import type { Binding } from './keymap.js';
import { classify, formatSequence, sequenceEquals, type Sequence } from './sequence.js';

export type MatchResult =
  | { type: 'run'; command: string; keys: Sequence }
  | { type: 'pending'; keys: Sequence; candidates: Binding[]; complete: Binding | null }
  | { type: 'end'; reason: 'no-match' | 'cancelled' | 'enter-no-match' | 'emptied' }
  | { type: 'none' };

export type Pending = Extract<MatchResult, { type: 'pending' }>;

export interface MatcherOptions {
  /** The active contexts, most specific first. Read on every feed. Default `['global']` (D22). */
  contexts?: () => string[];
}

export interface Matcher {
  /**
   * Feed one key. `null` (a bare modifier press or an unsupported key) is ignored. With
   * `{ repeat: true }` (auto-repeat) a pending combo is left unchanged; with nothing pending the key
   * is handled as usual, so a held arrow key keeps nudging.
   */
  feed(chord: Chord | null, event?: { repeat?: boolean }): MatchResult;
  /** The current pending combo, as a copy, or null. */
  pending(): Pending | null;
  /** Drop a pending combo without any result. */
  cancel(): void;
}

const GLOBAL = 'global';

function copyChord(c: Chord): Chord {
  return { key: c.key, ctrl: c.ctrl, alt: c.alt, shift: c.shift, meta: c.meta };
}

function copySeq(s: Sequence): Sequence {
  return s.map(copyChord);
}

function copyBinding(b: Binding): Binding {
  return { command: b.command, keys: copySeq(b.keys), context: b.context ?? GLOBAL };
}

function copyPending(p: Pending): Pending {
  return {
    type: 'pending',
    keys: copySeq(p.keys),
    candidates: p.candidates.map(copyBinding),
    complete: p.complete ? copyBinding(p.complete) : null,
  };
}

function plain(c: Chord, key: string): boolean {
  return c.key === key && !c.ctrl && !c.alt && !c.shift && !c.meta;
}

function hasModifier(c: Chord): boolean {
  return c.ctrl || c.alt || c.shift || c.meta;
}

/** Keys that start or extend a combo: an unmodified letter or digit. */
function isComboKey(c: Chord): boolean {
  return !hasModifier(c) && isLetterOrDigit(c.key);
}

/**
 * The bindings that count right now: active contexts only, malformed ones skipped, and for the same
 * keys only the most specific active context (the first binding if one context has two) (D22).
 */
function activeBindings(all: Binding[], contexts: string[]): Binding[] {
  const rank = new Map<string, number>();
  contexts.forEach((c, i) => {
    if (typeof c === 'string' && !rank.has(c)) rank.set(c, i);
  });
  const best = new Map<string, { rank: number; binding: Binding }>();
  for (const b of all) {
    const context = b.context ?? GLOBAL;
    const r = rank.get(context);
    if (r === undefined) continue;
    if (!Array.isArray(b.keys)) continue;
    const keys = copySeq(b.keys);
    if ('error' in classify(keys)) continue;
    const id = formatSequence(keys);
    const have = best.get(id);
    if (!have || r < have.rank)
      best.set(id, { rank: r, binding: { command: b.command, keys, context } });
  }
  return [...best.values()].map((e) => e.binding);
}

function startsWith(keys: Sequence, prefix: Sequence): boolean {
  return prefix.every((c, i) => sequenceEquals([c], [keys[i]!]));
}

/**
 * R3.3 as a pure state machine. `getBindings` and `opts.contexts` are read on every feed, so changes
 * between keys are honoured. There is no timer.
 */
export function createMatcher(getBindings: () => Binding[], opts: MatcherOptions = {}): Matcher {
  let keys: Sequence = [];
  let last: Pending | null = null;

  const readContexts = (): string[] => {
    const c = opts.contexts ? opts.contexts() : [GLOBAL];
    return Array.isArray(c) ? [...c] : [GLOBAL];
  };

  const clear = (): void => {
    keys = [];
    last = null;
  };

  const end = (reason: 'no-match' | 'cancelled' | 'enter-no-match' | 'emptied'): MatchResult => {
    clear();
    return { type: 'end', reason };
  };

  /** Where `keys` stands against the bindings read now. */
  const look = (active: Binding[]) => {
    const exact = active.find((b) => sequenceEquals(b.keys, keys)) ?? null;
    const longer = active.filter((b) => b.keys.length > keys.length && startsWith(b.keys, keys));
    return { exact, longer };
  };

  /** Rule 2, after a combo key was added to `keys`. */
  const evaluate = (active: Binding[]): MatchResult => {
    const { exact, longer } = look(active);
    if (longer.length > 0) {
      const p: Pending = {
        type: 'pending',
        keys: copySeq(keys),
        candidates: [...(exact ? [exact] : []), ...longer].map(copyBinding),
        complete: exact ? copyBinding(exact) : null,
      };
      last = p;
      return copyPending(p);
    }
    if (exact) {
      const result: MatchResult = {
        type: 'run',
        command: exact.command,
        keys: copySeq(keys),
      };
      clear();
      return result;
    }
    return end('no-match');
  };

  return {
    feed(chord, event) {
      // Read both inputs first, so a throwing callback leaves the state as it was.
      const active = activeBindings(getBindings(), readContexts());
      const waiting = keys.length > 0;

      if (chord === null || chord === undefined) {
        return last ? copyPending(last) : { type: 'none' };
      }
      const c = copyChord(chord);
      if (waiting && event?.repeat) return last ? copyPending(last) : { type: 'none' };

      if (!waiting) {
        // Rule 1.
        if (isComboKey(c)) {
          keys = [c];
          return evaluate(active);
        }
        if (isNamedKey(c.key) || hasModifier(c)) {
          const hit = active.find((b) => b.keys.length === 1 && sequenceEquals(b.keys, [c]));
          if (hit) return { type: 'run', command: hit.command, keys: [c] };
        }
        return { type: 'none' };
      }

      // Rule 3: a combo is pending.
      if (plain(c, 'Enter')) {
        const { exact } = look(active);
        if (exact) {
          const result: MatchResult = { type: 'run', command: exact.command, keys: copySeq(keys) };
          clear();
          return result;
        }
        return end('enter-no-match');
      }
      if (plain(c, 'Escape')) return end('cancelled');
      if (plain(c, 'Backspace')) {
        keys = keys.slice(0, -1);
        if (keys.length === 0) return end('emptied');
        const { longer } = look(active);
        if (longer.length === 0) return end('no-match');
        const result = evaluate(active);
        return result;
      }
      if (isComboKey(c)) {
        keys = [...keys, c];
        return evaluate(active);
      }
      return end('no-match');
    },

    pending() {
      return last ? copyPending(last) : null;
    },

    cancel() {
      clear();
    },
  };
}
