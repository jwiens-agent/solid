import { hasModifier, isLetterOrDigit, isNamedKey, type Chord } from './chord.js';
import { classify, type Sequence } from './sequence.js';

export interface RecorderState {
  /**
   * - `idle`: nothing recorded yet;
   * - `recording`: letters/digits so far, waiting for more or Enter;
   * - `done`: a complete shortcut is in `keys`;
   * - `cancelled`: Esc was pressed.
   */
  status: 'idle' | 'recording' | 'done' | 'cancelled';
  keys: Sequence;
  /** Set when the last key was refused; the state is otherwise unchanged. */
  error?: string;
}

export interface Recorder {
  /** Feed one chord (`null`, a bare modifier press, is ignored). Returns the new state (a copy). */
  feed(chord: Chord | null): RecorderState;
  /** The keys recorded so far (a copy). */
  keys(): Sequence;
  /** Start again. */
  reset(): void;
}

function copyChord(c: Chord): Chord {
  return { key: c.key, ctrl: c.ctrl, alt: c.alt, shift: c.shift, meta: c.meta };
}

/**
 * Shortcut capture for a "press the keys" field (R3.2, R3.3). A first chord with a modifier, or a
 * named key, completes at once. Unmodified letters and digits accumulate as a combo until Enter.
 * Backspace removes the last key, and an unmodified Esc cancels. After `done` or `cancelled` the
 * recorder ignores keys until `reset()`.
 */
export function createRecorder(): Recorder {
  let keys: Chord[] = [];
  let status: RecorderState['status'] = 'idle';

  const snapshot = (error?: string): RecorderState => {
    const s: RecorderState = { status, keys: keys.map(copyChord) };
    if (error !== undefined) s.error = error;
    return s;
  };

  const finish = (seq: Chord[]): RecorderState => {
    const r = classify(seq);
    if ('error' in r) return snapshot(r.error);
    keys = seq;
    status = 'done';
    return snapshot();
  };

  return {
    feed(chord) {
      if (chord === null || status === 'done' || status === 'cancelled') return snapshot();
      const c = copyChord(chord);
      const plain = !hasModifier(c);
      if (plain && c.key === 'Escape') {
        keys = [];
        status = 'cancelled';
        return snapshot();
      }
      if (status === 'recording') {
        if (plain && c.key === 'Enter') return finish(keys);
        if (plain && c.key === 'Backspace') {
          keys = keys.slice(0, -1);
          if (keys.length === 0) status = 'idle';
          return snapshot();
        }
        if (plain && isLetterOrDigit(c.key)) {
          keys = [...keys, c];
          return snapshot();
        }
        return snapshot('Only letters and digits can follow in a multi-key shortcut');
      }
      // idle: a modifier chord or a named key is a complete shortcut at once
      if (plain && isLetterOrDigit(c.key)) {
        keys = [c];
        status = 'recording';
        return snapshot();
      }
      if (hasModifier(c) || isNamedKey(c.key)) return finish([c]);
      return snapshot(`Unsupported key "${c.key}"`);
    },
    keys() {
      return keys.map(copyChord);
    },
    reset() {
      keys = [];
      status = 'idle';
    },
  };
}
