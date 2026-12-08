import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BindingTable,
  createMatcher,
  findConflicts,
  parseSequence,
  type Binding,
  type Chord,
} from '../src/index.js';

const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: parseSequence(keys),
  ...(context ? { context } : {}),
});
const ch = (s: string): Chord => parseSequence(s)[0]!;

afterEach(() => {
  vi.useRealTimers();
});

const base: Binding[] = [
  b('edit.undo', 'Ctrl+z'),
  b('sel.sr', 's r'),
  b('sel.s', 's'),
  b('sel.gs', 'g s'),
  b('sel.b', 'b'),
  b('nudge.up', 'ArrowUp'),
  b('nudge.upBig', 'Shift+ArrowUp'),
  b('cancel', 'Escape'),
];

describe('tester T4: matcher acceptance criteria, independent', () => {
  it('AC1/2: immediate and unique-complete shortcuts', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('Ctrl+z'))).toMatchObject({ type: 'run', command: 'edit.undo' });
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ type: 'run', command: 'nudge.up' });
    expect(m.feed(ch('Shift+ArrowUp'))).toMatchObject({ type: 'run', command: 'nudge.upBig' });
    expect(m.feed(ch('b'))).toMatchObject({ type: 'run', command: 'sel.b' });
    expect(m.feed(ch('s')).type).toBe('pending');
    expect(m.feed(ch('r'))).toMatchObject({ type: 'run', command: 'sel.sr' });
    expect(m.pending()).toBeNull();
  });
  it('AC3: s is pending with complete and candidates; Enter runs s', () => {
    const m = createMatcher(() => base);
    const r = m.feed(ch('s'));
    if (r.type !== 'pending') throw new Error('expected pending');
    expect(r.complete?.command).toBe('sel.s');
    expect(r.candidates.map((x) => x.command).sort()).toEqual(['sel.s', 'sel.sr']);
    expect(m.feed(ch('Enter'))).toMatchObject({ type: 'run', command: 'sel.s' });
    expect(m.pending()).toBeNull();
  });
  it('AC4/5: Enter with no complete, and no-match ends', () => {
    const m = createMatcher(() => base);
    m.feed(ch('g'));
    expect(m.feed(ch('Enter'))).toEqual({ type: 'end', reason: 'enter-no-match' });
    m.feed(ch('s'));
    expect(m.feed(ch('x'))).toEqual({ type: 'end', reason: 'no-match' });
    expect(m.feed(ch('q'))).toEqual({ type: 'end', reason: 'no-match' });
    expect(m.pending()).toBeNull();
  });
  it('AC6: Backspace empties, and the combo can be retyped', () => {
    const m = createMatcher(() => base);
    m.feed(ch('g'));
    expect(m.feed(ch('Backspace'))).toEqual({ type: 'end', reason: 'emptied' });
    m.feed(ch('g'));
    expect(m.feed(ch('s'))).toMatchObject({ type: 'run', command: 'sel.gs' });
  });
  it('AC6: Backspace keeps earlier keys of a longer combo', () => {
    const bs = [b('x.abc', 'a b c'), b('x.abd', 'a b d')];
    const m = createMatcher(() => bs);
    m.feed(ch('a'));
    m.feed(ch('b'));
    const r = m.feed(ch('Backspace'));
    expect(r.type).toBe('pending');
    if (r.type === 'pending') expect(r.keys).toEqual(parseSequence('a'));
    m.feed(ch('b'));
    expect(m.feed(ch('d'))).toMatchObject({ type: 'run', command: 'x.abd' });
  });
  it('AC7: Escape cancels without running the Escape binding', () => {
    const m = createMatcher(() => base);
    m.feed(ch('g'));
    expect(m.feed(ch('Escape'))).toEqual({ type: 'end', reason: 'cancelled' });
    expect(m.feed(ch('Escape'))).toMatchObject({ type: 'run', command: 'cancel' });
  });
  it('AC8: arrows and modified chords end a pending combo and run nothing', () => {
    const m = createMatcher(() => base);
    m.feed(ch('g'));
    expect(m.feed(ch('ArrowUp'))).toEqual({ type: 'end', reason: 'no-match' });
    m.feed(ch('g'));
    expect(m.feed(ch('Ctrl+z'))).toEqual({ type: 'end', reason: 'no-match' });
    m.feed(ch('g'));
    expect(m.feed(ch('Shift+Enter'))).toEqual({ type: 'end', reason: 'no-match' });
    m.feed(ch('g'));
    expect(m.feed(ch('Ctrl+Escape'))).toEqual({ type: 'end', reason: 'no-match' });
  });
  it('AC9: repeat, bare modifier and an hour of fake time change nothing', () => {
    vi.useFakeTimers();
    const m = createMatcher(() => base);
    const first = m.feed(ch('s'));
    vi.advanceTimersByTime(3_600_000);
    expect(m.pending()).toEqual(first);
    expect(m.feed(ch('r'), { repeat: true })).toEqual(first);
    expect(m.feed(null)).toEqual(first);
    expect(m.pending()).toEqual(first);
    expect(m.feed(ch('r'))).toMatchObject({ type: 'run', command: 'sel.sr' });
  });
  it('AC9: a repeat with nothing pending is processed normally', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('ArrowUp'), { repeat: true })).toMatchObject({ type: 'run' });
  });
  it('AC10: named keys never start a combo, even if bound with a following key', () => {
    const m = createMatcher(() => base);
    for (const k of ['ArrowDown', 'Escape', 'Delete', 'Backspace', 'Enter', 'Tab', 'Space', 'F1']) {
      const r = m.feed(ch(k));
      expect(r.type, k).not.toBe('pending');
      expect(m.pending(), k).toBeNull();
    }
  });
  it('AC11: bindings read on every feed', () => {
    let list: Binding[] = base;
    const m = createMatcher(() => list);
    m.feed(ch('g'));
    list = [b('new.gx', 'g x')];
    expect(m.feed(ch('x'))).toMatchObject({ type: 'run', command: 'new.gx' });
  });
  it('a throwing getBindings leaves the pending combo as it was', () => {
    let boom = false;
    const m = createMatcher(() => {
      if (boom) throw new Error('x');
      return base;
    });
    const p = m.feed(ch('s'));
    boom = true;
    expect(() => m.feed(ch('r'))).toThrow();
    boom = false;
    expect(m.pending()).toEqual(p);
    expect(m.feed(ch('r'))).toMatchObject({ type: 'run', command: 'sel.sr' });
  });
  it('results are copies', () => {
    const m = createMatcher(() => base);
    const r = m.feed(ch('s'));
    if (r.type !== 'pending') throw new Error();
    r.keys[0]!.key = 'zzz';
    r.candidates[0]!.keys[0]!.key = 'zzz';
    expect(m.pending()?.keys[0]!.key).toBe('s');
    expect(m.pending()?.candidates[0]!.keys[0]!.key).toBe('s');
    const fed = ch('r');
    const run = m.feed(fed);
    fed.key = 'q';
    if (run.type === 'run') expect(run.keys[1]!.key).toBe('r');
  });
  it('malformed bindings are skipped, not thrown on', () => {
    const bad = [
      { command: 'bad', keys: [] },
      { command: 'bad2', keys: [{ key: 'a' }] },
      b('ok', 'b'),
    ] as unknown as Binding[];
    const m = createMatcher(() => bad);
    expect(m.feed(ch('b'))).toMatchObject({ type: 'run', command: 'ok' });
  });
  it('inherited-key command ids are fine', () => {
    const m = createMatcher(() => [b('__proto__', 'b'), b('constructor', 'Ctrl+q')]);
    expect(m.feed(ch('b'))).toMatchObject({ type: 'run', command: '__proto__' });
    expect(m.feed(ch('Ctrl+q'))).toMatchObject({ type: 'run', command: 'constructor' });
  });
});

describe('tester T4: AC12 contexts', () => {
  const all = [
    ...base,
    b('p.up', 'ArrowUp', 'preview'),
    b('p.esc', 'Escape', 'preview'),
    b('p.enter', 'Enter', 'preview'),
    b('p.tab', 'Tab', 'preview'),
  ];
  it('default is global only', () => {
    const m = createMatcher(() => all);
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'nudge.up' });
    expect(m.feed(ch('Tab'))).toEqual({ type: 'none' });
  });
  it('preview only', () => {
    const m = createMatcher(() => all, { contexts: () => ['preview'] });
    for (const [k, c] of [
      ['ArrowUp', 'p.up'],
      ['Escape', 'p.esc'],
      ['Enter', 'p.enter'],
      ['Tab', 'p.tab'],
    ] as const)
      expect(m.feed(ch(k))).toMatchObject({ type: 'run', command: c });
    expect(m.feed(ch('Ctrl+z'))).toEqual({ type: 'none' });
    expect(m.feed(ch('b'))).toEqual({ type: 'end', reason: 'no-match' });
  });
  it('preview then global; changes honoured; inherited names inactive', () => {
    let ctx = ['preview', 'global'];
    const m = createMatcher(() => all, { contexts: () => ctx });
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'p.up' });
    expect(m.feed(ch('Ctrl+z'))).toMatchObject({ command: 'edit.undo' });
    ctx = ['global'];
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'nudge.up' });
    ctx = ['constructor', 'toString'];
    expect(m.feed(ch('ArrowUp'))).toEqual({ type: 'none' });
  });
});

describe('tester T4: AC13 command to context map', () => {
  const defaults = [
    b('nudge.left', 'ArrowLeft'),
    b('edit.undo', 'Ctrl+z'),
    b('preview.side', 'Tab', 'preview'),
  ];
  const map = { 'preview.side': 'preview', 'preview.extra': 'preview' };
  const mk = (o = {}) => new BindingTable(defaults, o, { contexts: map });

  it('no-default command keeps its context, no false conflict, matcher runs both', () => {
    const t = mk();
    t.set('preview.extra', [parseSequence('ArrowLeft')]);
    const row = t.all().find((x) => x.command === 'preview.extra');
    expect(row?.context).toBe('preview');
    expect(findConflicts(t.all())).toEqual([]);
    const g = createMatcher(() => t.all(), { contexts: () => ['global'] });
    expect(g.feed(ch('ArrowLeft'))).toMatchObject({ command: 'nudge.left' });
    const p = createMatcher(() => t.all(), { contexts: () => ['preview', 'global'] });
    expect(p.feed(ch('ArrowLeft'))).toMatchObject({ command: 'preview.extra' });
  });
  it('same keys twice in preview conflict', () => {
    const t = mk();
    t.set('preview.extra', [parseSequence('Tab')]);
    const cs = findConflicts(t.all());
    expect(cs).toHaveLength(1);
    expect(cs[0]!.context).toBe('preview');
    expect([...cs[0]!.commands].sort()).toEqual(['preview.extra', 'preview.side']);
  });
  it('overrides load in preview, also after rebuild from overrides()', () => {
    const t = new BindingTable(defaults, { 'preview.extra': ['ArrowLeft'] }, { contexts: map });
    expect(t.all().find((x) => x.command === 'preview.extra')?.context).toBe('preview');
    const t2 = mk();
    t2.set('preview.extra', [parseSequence('ArrowLeft')]);
    const t3 = new BindingTable(defaults, t2.overrides(), { contexts: map });
    expect(t3.all().find((x) => x.command === 'preview.extra')?.context).toBe('preview');
  });
  it('reset keeps context; rebinding uses preview', () => {
    const t = mk();
    t.set('preview.extra', [parseSequence('ArrowLeft')]);
    t.reset('preview.extra');
    expect(t.all().filter((x) => x.command === 'preview.extra')).toEqual([]);
    t.set('preview.extra', [parseSequence('F2')]);
    t.reset();
    t.set('preview.extra', [parseSequence('F3')]);
    expect(t.all().find((x) => x.command === 'preview.extra')?.context).toBe('preview');
  });
  it('mismatch and invalid map entries throw', () => {
    expect(() => new BindingTable(defaults, {}, { contexts: { 'preview.side': 'other' } })).toThrow(
      /preview\.side/,
    );
    try {
      new BindingTable(defaults, {}, { contexts: { 'preview.side': 'other' } });
    } catch (e) {
      expect(String(e)).toContain('preview');
      expect(String(e)).toContain('other');
    }
    for (const bad of ['', 5, null]) {
      expect(
        () => new BindingTable(defaults, {}, { contexts: { x: bad as unknown as string } }),
      ).toThrow();
    }
  });
  it('unmapped command is global; no opts behaves as T3; map is copied', () => {
    const t = new BindingTable(defaults);
    t.set('other.cmd', [parseSequence('F5')]);
    expect(t.all().find((x) => x.command === 'other.cmd')?.context ?? 'global').toBe('global');
    const m: Record<string, string> = { 'preview.extra': 'preview' };
    const t2 = new BindingTable(defaults, {}, { contexts: m });
    m['preview.extra'] = 'changed';
    t2.set('preview.extra', [parseSequence('F6')]);
    expect(t2.all().find((x) => x.command === 'preview.extra')?.context).toBe('preview');
  });
  it('inherited keys of opts.contexts are ignored', () => {
    const proto = { 'preview.extra': 'preview' };
    const o = Object.create(proto) as Record<string, string>;
    const t = new BindingTable(defaults, {}, { contexts: o });
    t.set('preview.extra', [parseSequence('F6')]);
    expect(t.all().find((x) => x.command === 'preview.extra')?.context ?? 'global').toBe('global');
  });
});
