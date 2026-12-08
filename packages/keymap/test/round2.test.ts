import { describe, expect, it } from 'vitest';
import { RESERVED, RESERVED_RAW, browserReserved } from '../src/conflicts.js';
import {
  BindingTable,
  formatSequence,
  parseSequence,
  type Binding,
  type Chord,
} from '../src/index.js';

const defaults: Binding[] = [{ command: 'edit.undo', keys: parseSequence('Ctrl+z') }];

describe('set copies chords by reading fields', () => {
  it('accepts a typed class whose fields are prototype getters', () => {
    class TypedChord {
      get key() {
        return 'x';
      }
      get ctrl() {
        return true;
      }
      get alt() {
        return false;
      }
      get shift() {
        return false;
      }
      get meta() {
        return false;
      }
    }
    const t = new BindingTable(defaults);
    t.set('edit.undo', [[new TypedChord() as unknown as Chord]]);
    expect(t.overrides()).toEqual({ 'edit.undo': ['Ctrl+x'] });
    const t2 = new BindingTable(defaults, t.overrides());
    expect(formatSequence(t2.forCommand('edit.undo')[0]!)).toBe('Ctrl+x');
  });
});

describe('reserved chords', () => {
  it('every RESERVED entry is canonical and every raw entry is reserved', () => {
    expect(RESERVED.size).toBeGreaterThan(0);
    for (const e of RESERVED) expect(e).toBe(formatSequence(parseSequence(e)));
    for (const raw of RESERVED_RAW) expect(browserReserved(parseSequence(raw)), raw).toBe(true);
  });
});

describe('modifier lookup uses own aliases only', () => {
  for (const bad of ['constructor+a', '__proto__+a', 'toString+a']) {
    it(`${bad} throws Unknown modifier`, () => {
      expect(() => parseSequence(bad)).toThrow(/Unknown modifier/);
    });
  }
  it('the constructor ignores such a stored override like other invalid text', () => {
    const t = new BindingTable(defaults, { 'edit.undo': ['constructor+a', 'Ctrl+y', 'nonsense+'] });
    expect(t.overrides()).toEqual({ 'edit.undo': ['Ctrl+y'] });
  });
});
