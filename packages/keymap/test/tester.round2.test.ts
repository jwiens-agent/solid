import { describe, expect, it } from 'vitest';
import { RESERVED, RESERVED_RAW } from '../src/conflicts.js';
import * as api from '../src/index.js';
import {
  BindingTable,
  browserReserved,
  formatSequence,
  parseChord,
  parseSequence,
  type Binding,
  type Chord,
  type Sequence,
} from '../src/index.js';

const defaults = (): Binding[] => [
  { command: 'edit.undo', keys: parseSequence('Ctrl+z') },
  { command: 'nudge.left', keys: parseSequence('ArrowLeft') },
];

// Chord whose five fields live only on the prototype (a typed object, not plain data).
class GetterChord {
  constructor(private readonly o: Chord) {}
  get key() {
    return this.o.key;
  }
  get ctrl() {
    return this.o.ctrl;
  }
  get alt() {
    return this.o.alt;
  }
  get shift() {
    return this.o.shift;
  }
  get meta() {
    return this.o.meta;
  }
}
const getter = (text: string) => new GetterChord(parseChord(text)) as unknown as Chord;

describe('R2-1 copyChord via set/all/forCommand', () => {
  it('prototype-getter chord: overrides and constructor round trip', () => {
    const t = new BindingTable(defaults());
    t.set('edit.undo', [[getter('Ctrl+x')]]);
    expect(t.overrides()).toEqual({ 'edit.undo': ['Ctrl+x'] });
    const t2 = new BindingTable(defaults(), t.overrides());
    expect(t2.forCommand('edit.undo').map(formatSequence)).toEqual(['Ctrl+x']);
  });
  it('getter chords in a two-chord sequence are stored as plain data', () => {
    const t = new BindingTable(defaults());
    t.set('edit.undo', [[getter('k'), getter('c')]]);
    expect(t.overrides()).toEqual({ 'edit.undo': ['k c'] });
    for (const c of t.forCommand('edit.undo')[0]!) {
      expect(Object.keys(c).sort()).toEqual(['alt', 'ctrl', 'key', 'meta', 'shift']);
      expect(Object.getPrototypeOf(c)).toBe(Object.prototype);
    }
    for (const b of t.all())
      for (const c of b.keys) expect(Object.getPrototypeOf(c)).toBe(Object.prototype);
  });
  it('extra fields on a chord are not stored', () => {
    const t = new BindingTable(defaults());
    const c = { ...parseChord('Ctrl+x'), junk: 1 } as unknown as Chord;
    t.set('edit.undo', [[c]]);
    expect(Object.keys(t.forCommand('edit.undo')[0]![0]!).sort()).toEqual([
      'alt',
      'ctrl',
      'key',
      'meta',
      'shift',
    ]);
  });
  it('error message for a getter-class invalid sequence still names the sequence', () => {
    const t = new BindingTable(defaults());
    const bad: Sequence = [getter('Ctrl+a'), getter('b')];
    expect(() => t.set('edit.undo', [bad])).toThrow(/Ctrl\+a b/);
    expect(t.overrides()).toEqual({});
  });
});

describe('R2-2 reserved lists', () => {
  it('RESERVED_RAW and RESERVED are non-empty and consistent', () => {
    expect(RESERVED_RAW.length).toBeGreaterThan(10);
    expect(RESERVED.size).toBeGreaterThan(0);
    for (const e of RESERVED) expect(formatSequence(parseSequence(e))).toBe(e);
    for (const raw of RESERVED_RAW) {
      expect(browserReserved(parseSequence(raw)), raw).toBe(true);
      expect(RESERVED.has(formatSequence(parseSequence(raw))), raw).toBe(true);
    }
  });
  it('public API does not export the lists', () => {
    expect('RESERVED' in api).toBe(false);
    expect('RESERVED_RAW' in api).toBe(false);
    expect(Object.keys(api)).toContain('browserReserved');
  });
});

describe('R2-3 own modifier aliases only', () => {
  for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    it(`${name}+a throws Unknown modifier`, () => {
      expect(() => parseChord(`${name}+a`)).toThrow(/Unknown modifier/);
      expect(() => parseSequence(`${name}+a`)).toThrow(/Unknown modifier/);
    });
  }
  it('real aliases still work, case-insensitively', () => {
    for (const [txt, out] of [
      ['CONTROL+a', 'Ctrl+a'],
      ['Option+a', 'Alt+a'],
      ['cmd+a', 'Meta+a'],
      ['super+a', 'Meta+a'],
      ['win+a', 'Meta+a'],
    ] as const)
      expect(formatSequence(parseSequence(txt))).toBe(out);
  });
  it('constructor ignores such stored overrides, keeping valid ones and other commands', () => {
    const t = new BindingTable(defaults(), {
      'edit.undo': ['__proto__+a'],
      'nudge.left': ['constructor+a', 'Shift+ArrowLeft'],
    });
    expect(t.forCommand('edit.undo')).toEqual([]);
    expect(t.forCommand('nudge.left').map(formatSequence)).toEqual(['Shift+ArrowLeft']);
  });
});

describe('R2-4 set error message', () => {
  it('names Ctrl+a b and a reason, table unchanged', () => {
    const t = new BindingTable(defaults());
    const before = t.all();
    let msg = '';
    try {
      t.set('edit.undo', [[...parseSequence('Ctrl+a'), ...parseSequence('b')]]);
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toContain('Ctrl+a b');
    expect(msg).toContain('edit.undo');
    expect(msg.length).toBeGreaterThan('Invalid sequence "Ctrl+a b" for edit.undo: '.length);
    expect(t.all()).toEqual(before);
  });
});
