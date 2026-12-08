import { describe, expect, it } from 'vitest';
import {
  BindingTable,
  browserReserved,
  chordFromEvent,
  formatChord,
  formatSequence,
  parseSequence,
  type Binding,
} from '../src/index.js';

const f = (e: Parameters<typeof chordFromEvent>[0]) => {
  const c = chordFromEvent(e);
  return c ? formatChord(c) : null;
};
const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: parseSequence(keys),
  ...(context ? { context } : {}),
});
const defaults = [
  b('edit.undo', 'Ctrl+Z'),
  b('edit.redo', 'Ctrl+Y'),
  b('edit.redo', 'Ctrl+Shift+Z'),
  b('view.fit', 'f', 'canvas'),
];
const keysOf = (t: BindingTable, id: string) => t.forCommand(id).map(formatSequence);

describe('numpad with NumLock', () => {
  it('Numpad1: NumLock on gives the digit, off gives End', () => {
    expect(f({ code: 'Numpad1', key: '1' })).toBe('1');
    expect(f({ code: 'Numpad1', key: 'End' })).toBe('End');
  });
  it('other NumLock-off keys give their named key', () => {
    expect(f({ code: 'Numpad2', key: 'ArrowDown' })).toBe('ArrowDown');
    expect(f({ code: 'Numpad7', key: 'Home' })).toBe('Home');
    expect(f({ code: 'Numpad9', key: 'PageUp' })).toBe('PageUp');
    expect(f({ code: 'Numpad0', key: 'Insert' })).toBe('Insert');
  });
  it('Numpad5 NumLock off (key Clear) falls back to the digit', () => {
    expect(f({ code: 'Numpad5', key: 'Clear' })).toBe('5');
  });
  it('Digit keys always give the digit', () => {
    expect(f({ code: 'Digit1', key: '1' })).toBe('1');
    expect(f({ code: 'Digit1', key: '!', shiftKey: true })).toBe('Shift+1');
  });
});

describe('browserReserved', () => {
  it('eight canonical lookups (regression)', () => {
    for (const s of [
      'Ctrl+Shift+r',
      'Ctrl+r',
      'F5',
      'Ctrl+F5',
      'Meta+Shift+w',
      'Meta+Shift+t',
      'Meta+Shift+n',
      'Ctrl+Shift+w',
    ]) {
      expect(browserReserved(parseSequence(s)), s).toBe(true);
    }
  });
  it('Ctrl+Shift+R and Meta+Shift+W are reserved (regressions)', () => {
    expect(browserReserved(parseSequence('Ctrl+Shift+R'))).toBe(true);
    expect(browserReserved(parseSequence('Meta+Shift+W'))).toBe(true);
  });
  it('unrelated chords are not reserved', () => {
    expect(browserReserved(parseSequence('Ctrl+z'))).toBe(false);
    expect(browserReserved(parseSequence('F6'))).toBe(false);
  });
});

describe('BindingTable.set validation', () => {
  it('throws naming the sequence and reason, and leaves the table unchanged', () => {
    const t = new BindingTable(defaults);
    const before = t.all().map((x) => `${x.command} ${formatSequence(x.keys)}`);
    const bad = [{ key: 'q', ctrl: false, alt: false, shift: false, meta: false }];
    const bad2 = [{ key: '?', ctrl: true, alt: false, shift: false, meta: false }];
    expect(() => t.set('edit.undo', [parseSequence('Ctrl+k'), bad2])).toThrowError(
      /Ctrl\+\?.*Unsupported key "\?"/,
    );
    expect(() => t.set('edit.undo', [[]])).toThrowError(/Empty sequence/);
    expect(() =>
      t.set('edit.undo', [
        [...bad, { key: 'ArrowUp', ctrl: false, alt: false, shift: false, meta: false }],
      ]),
    ).toThrowError(/multi-key/);
    expect(t.all().map((x) => `${x.command} ${formatSequence(x.keys)}`)).toEqual(before);
    expect(t.overrides()).toEqual({});
  });
  it('set(id, []) still unbinds', () => {
    const t = new BindingTable(defaults);
    t.set('edit.undo', []);
    expect(keysOf(t, 'edit.undo')).toEqual([]);
    expect(t.overrides()).toEqual({ 'edit.undo': [] });
  });
  it('overrides() reproduces the table after a successful set', () => {
    const t = new BindingTable(defaults);
    t.set('edit.undo', [parseSequence('Ctrl+k'), parseSequence('s r')]);
    t.set('new.cmd', [parseSequence('Alt+x')]);
    const u = new BindingTable(defaults, t.overrides());
    expect(u.all()).toEqual(t.all());
    expect(keysOf(u, 'edit.undo')).toEqual(keysOf(t, 'edit.undo'));
  });
});

describe('BindingTable copies', () => {
  it('mutating the set input does not change overrides()', () => {
    const t = new BindingTable(defaults);
    const input = [parseSequence('Ctrl+k')];
    t.set('edit.undo', input);
    const before = t.overrides();
    input[0]![0]!.key = 'q';
    input[0]!.push(input[0]![0]!);
    input.pop();
    expect(t.overrides()).toEqual(before);
    expect(keysOf(t, 'edit.undo')).toEqual(['Ctrl+k']);
  });
  it('mutating all() output does not change overrides()', () => {
    const t = new BindingTable(defaults);
    t.set('edit.undo', [parseSequence('Ctrl+k')]);
    const before = t.overrides();
    for (const x of t.all()) {
      x.keys[0]!.key = 'q';
      x.keys.length = 0;
    }
    expect(t.overrides()).toEqual(before);
    expect(keysOf(t, 'edit.undo')).toEqual(['Ctrl+k']);
  });
});

describe('overrides() with unusual ids', () => {
  it('__proto__ is an own property and round-trips', () => {
    const t = new BindingTable(defaults);
    t.set('__proto__', [parseSequence('Ctrl+k')]);
    const o = t.overrides();
    expect(Object.prototype.hasOwnProperty.call(o, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
    const u = new BindingTable(defaults, o);
    expect(keysOf(u, '__proto__')).toEqual(['Ctrl+k']);
    expect(u.overrides()).toEqual(o);
  });
});
