import { describe, expect, it } from 'vitest';
import {
  BindingTable,
  browserReserved,
  chordFromEvent,
  formatSequence,
  parseSequence,
  type Binding,
  type Sequence,
} from '../src/index.js';

const ev = (o: Record<string, unknown>) =>
  chordFromEvent({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...o } as never);
const fmt = (o: Record<string, unknown>) => {
  const c = ev(o);
  return c ? formatSequence([c]) : null;
};
const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: parseSequence(keys),
  ...(context ? { context } : {}),
});
const defaults = () => [
  b('edit.undo', 'Ctrl+z'),
  b('nudge.left', 'ArrowLeft'),
  b('nudge.left', 'a'),
];

describe('R1-1 numpad NumLock', () => {
  const cases: [string, string, string][] = [
    ['Numpad1', 'End', 'End'],
    ['Numpad2', 'ArrowDown', 'ArrowDown'],
    ['Numpad4', 'ArrowLeft', 'ArrowLeft'],
    ['Numpad6', 'ArrowRight', 'ArrowRight'],
    ['Numpad7', 'Home', 'Home'],
    ['Numpad8', 'ArrowUp', 'ArrowUp'],
    ['Numpad9', 'PageUp', 'PageUp'],
    ['Numpad3', 'PageDown', 'PageDown'],
    ['Numpad0', 'Insert', 'Insert'],
  ];
  for (const [code, key, want] of cases) {
    it(`${code} NumLock off (${key}) -> ${want}`, () => expect(fmt({ code, key })).toBe(want));
  }
  for (let d = 0; d <= 9; d++) {
    it(`Numpad${d} NumLock on -> ${d}`, () =>
      expect(fmt({ code: `Numpad${d}`, key: String(d) })).toBe(String(d)));
  }
  it('Numpad5 with Clear -> 5', () => expect(fmt({ code: 'Numpad5', key: 'Clear' })).toBe('5'));
  it('Digit1 stays 1 and Digit key is not overridden by named key', () => {
    expect(fmt({ code: 'Digit1', key: '1' })).toBe('1');
    expect(fmt({ code: 'Digit1', key: 'End' })).toBe('1');
  });
  it('modifiers kept with numpad named key', () => {
    expect(fmt({ code: 'Numpad1', key: 'End', shiftKey: true })).toBe('Shift+End');
  });
});

describe('R1-2 browserReserved', () => {
  for (const s of [
    'Ctrl+Shift+R',
    'Ctrl+R',
    'F5',
    'Ctrl+F5',
    'Meta+Shift+W',
    'Meta+Shift+T',
    'Meta+Shift+N',
    'Ctrl+W',
  ]) {
    it(`${s} reserved`, () => expect(browserReserved(parseSequence(s))).toBe(true));
  }
  for (const s of ['Ctrl+Z', 'F6', 'Shift+F5', 'Ctrl+S', 'Alt+N']) {
    it(`${s} not reserved`, () => expect(browserReserved(parseSequence(s))).toBe(false));
  }
  it('Meta+Shift+W from a real event is reserved', () => {
    const c = ev({ code: 'KeyW', key: 'W', metaKey: true, shiftKey: true })!;
    expect(browserReserved([c])).toBe(true);
  });
  it('Ctrl+Shift+R from a real event is reserved', () => {
    const c = ev({ code: 'KeyR', key: 'R', ctrlKey: true, shiftKey: true })!;
    expect(browserReserved([c])).toBe(true);
  });
});

describe('R1-3 set validation', () => {
  const bad: [string, Sequence][] = [
    ['empty sequence', []],
    [
      'shift alone',
      [{ key: 'Shift' as never, ctrl: false, alt: false, shift: true, meta: false } as never],
    ],
    ['modifier + multi-key', [...parseSequence('Ctrl+a'), ...parseSequence('b')]],
  ];
  for (const [name, seq] of bad) {
    it(`throws and leaves table unchanged: ${name}`, () => {
      const t = new BindingTable(defaults());
      const allBefore = JSON.stringify(t.all());
      const ovBefore = JSON.stringify(t.overrides());
      expect(() => t.set('edit.undo', [parseSequence('Ctrl+y'), seq])).toThrow(Error);
      expect(JSON.stringify(t.all())).toBe(allBefore);
      expect(JSON.stringify(t.overrides())).toBe(ovBefore);
    });
  }
  it('error names the command or sequence and a reason', () => {
    const t = new BindingTable(defaults());
    let msg = '';
    try {
      t.set('edit.undo', [
        parseSequence('Ctrl+y'),
        [...parseSequence('Ctrl+a'), ...parseSequence('b')],
      ]);
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toContain('Ctrl+a b');
    expect(msg.length).toBeGreaterThan('Ctrl+a b'.length + 5);
  });
  it('set(id, []) unbinds', () => {
    const t = new BindingTable(defaults());
    t.set('edit.undo', []);
    expect(t.forCommand('edit.undo')).toEqual([]);
    expect(t.overrides()).toEqual({ 'edit.undo': [] });
  });
  it('overrides() round-trips through the constructor', () => {
    const t = new BindingTable(defaults());
    t.set('edit.undo', [parseSequence('Ctrl+y'), parseSequence('g h')]);
    t.set('nudge.left', []);
    t.set('new.cmd', [parseSequence('F2')]);
    const u = new BindingTable(defaults(), t.overrides());
    expect(u.all()).toEqual(t.all());
    for (const id of ['edit.undo', 'nudge.left', 'new.cmd'])
      expect(u.forCommand(id)).toEqual(t.forCommand(id));
  });
});

describe('R1-4 copies', () => {
  it('mutating set input does not change the table', () => {
    const t = new BindingTable(defaults());
    const input = [parseSequence('Ctrl+y')];
    t.set('edit.undo', input);
    const ov = JSON.stringify(t.overrides());
    input[0]![0]!.key = 'q' as never;
    input[0]![0]!.ctrl = false;
    input.push(parseSequence('F2'));
    expect(JSON.stringify(t.overrides())).toBe(ov);
    expect(formatSequence(t.forCommand('edit.undo')[0]!)).toBe('Ctrl+y');
  });
  it('mutating all() output does not change the table', () => {
    const t = new BindingTable(defaults());
    t.set('edit.undo', [parseSequence('Ctrl+y')]);
    const ov = JSON.stringify(t.overrides());
    const all = t.all();
    for (const x of all) {
      x.keys[0]!.key = 'q' as never;
      x.keys[0]!.shift = true;
      x.keys.push(x.keys[0]!);
    }
    expect(JSON.stringify(t.overrides())).toBe(ov);
    expect(formatSequence(t.all().find((x) => x.command === 'edit.undo')!.keys)).toBe('Ctrl+y');
  });
});

describe('R1-5 __proto__ ids', () => {
  it('own property, plain prototype, round trip', () => {
    const t = new BindingTable(defaults());
    t.set('__proto__', [parseSequence('F3')]);
    const o = t.overrides();
    expect(Object.prototype.hasOwnProperty.call(o, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(o)).toBe(Object.prototype);
    expect(Object.keys(o)).toContain('__proto__');
    const u = new BindingTable(defaults(), JSON.parse(JSON.stringify(o)) as never);
    expect(u.forCommand('__proto__').map(formatSequence)).toEqual(['F3']);
  });
});
