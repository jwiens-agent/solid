import { describe, expect, it } from 'vitest';
import {
  BindingTable,
  createMatcher,
  findConflicts,
  formatSequence,
  parseSequence,
  type Binding,
} from '../src/index.js';

const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: parseSequence(keys),
  ...(context ? { context } : {}),
});
const defaults = [
  b('nudge.left', 'ArrowLeft'),
  b('edit.undo', 'Ctrl+z'),
  b('preview.side', 'Tab', 'preview'),
];
const contexts = { 'preview.side': 'preview', 'preview.extra': 'preview' };
const make = (overrides = {}) => new BindingTable(defaults, overrides, { contexts });
const ctxOf = (t: BindingTable, id: string) => t.all().find((x) => x.command === id)?.context;
const seq = (s: string) => parseSequence(s);

describe('BindingTable opts.contexts (D34)', () => {
  it('set on a command with no defaults binds it in its mapped context', () => {
    const t = make();
    t.set('preview.extra', [seq('ArrowLeft')]);
    const e = t.all().filter((x) => x.command === 'preview.extra');
    expect(e).toHaveLength(1);
    expect(e[0]!.context).toBe('preview');
    expect(findConflicts(t.all())).toEqual([]);
    const m = createMatcher(() => t.all(), { contexts: () => ['global'] });
    expect(m.feed(seq('ArrowLeft')[0]!)).toMatchObject({ type: 'run', command: 'nudge.left' });
    const m2 = createMatcher(() => t.all(), { contexts: () => ['preview', 'global'] });
    expect(m2.feed(seq('ArrowLeft')[0]!)).toMatchObject({ type: 'run', command: 'preview.extra' });
  });

  it('the same keys on a second command in the same mapped context is one conflict', () => {
    const t = make();
    t.set('preview.extra', [seq('Tab')]);
    const c = findConflicts(t.all());
    expect(c).toHaveLength(1);
    expect(formatSequence(c[0]!.keys)).toBe('Tab');
    expect(c[0]!.context).toBe('preview');
    expect([...c[0]!.commands].sort()).toEqual(['preview.extra', 'preview.side']);
  });

  it('stored overrides load in the mapped context, also after a round trip', () => {
    const t = make({ 'preview.extra': ['ArrowLeft'] });
    expect(ctxOf(t, 'preview.extra')).toBe('preview');
    expect(findConflicts(t.all())).toEqual([]);

    const t2 = make();
    t2.set('preview.extra', [seq('ArrowLeft')]);
    const t3 = make(t2.overrides());
    expect(ctxOf(t3, 'preview.extra')).toBe('preview');
    expect(t3.forCommand('preview.extra').map(formatSequence)).toEqual(['ArrowLeft']);
  });

  it('reset keeps the command unbound and in its context, and it can be bound again', () => {
    for (const reset of [
      (t: BindingTable) => t.reset('preview.extra'),
      (t: BindingTable) => t.reset(),
    ]) {
      const t = make();
      t.set('preview.extra', [seq('ArrowLeft')]);
      reset(t);
      expect(t.forCommand('preview.extra')).toEqual([]);
      expect(t.all().some((x) => x.command === 'preview.extra')).toBe(false);
      expect(t.overrides()).toEqual({});
      t.set('preview.extra', [seq('x')]);
      expect(ctxOf(t, 'preview.extra')).toBe('preview');
    }
  });

  it('unbinding with [] keeps the context for the next binding', () => {
    const t = make({ 'preview.extra': ['a'] });
    t.set('preview.extra', []);
    t.set('preview.extra', [seq('b')]);
    expect(ctxOf(t, 'preview.extra')).toBe('preview');
  });

  it('a default whose context differs from the map throws, naming the command and both contexts', () => {
    expect(() => new BindingTable(defaults, {}, { contexts: { 'preview.side': 'other' } })).toThrow(
      /preview\.side.*preview.*other|preview\.side.*other.*preview/,
    );
    // undefined reads as global
    expect(() => new BindingTable(defaults, {}, { contexts: { 'nudge.left': 'preview' } })).toThrow(
      /nudge\.left.*global.*preview/,
    );
    // any of a command's defaults, not only the first
    expect(
      () => new BindingTable([b('c', 'a', 'x'), b('c', 'b', 'y')], {}, { contexts: { c: 'x' } }),
    ).toThrow(/"c".*"y".*"x"/);
  });

  it('an empty or non-string context throws', () => {
    expect(() => new BindingTable([], {}, { contexts: { a: '' } })).toThrow(/"a"/);
    expect(() => new BindingTable([], {}, { contexts: { a: 5 as unknown as string } })).toThrow(
      /"a"/,
    );
    expect(
      () => new BindingTable([], {}, { contexts: { a: null as unknown as string } }),
    ).toThrow();
  });

  it('a map entry that agrees with the defaults is fine', () => {
    const t = new BindingTable(
      defaults,
      {},
      { contexts: { 'nudge.left': 'global', 'preview.side': 'preview' } },
    );
    expect(ctxOf(t, 'preview.side')).toBe('preview');
  });

  it('a command in neither the defaults nor the map is global', () => {
    const t = make();
    t.set('unknown.cmd', [seq('F2')]);
    expect(ctxOf(t, 'unknown.cmd')).toBe('global');
    const t2 = make({ 'other.cmd': ['F3'] });
    expect(ctxOf(t2, 'other.cmd')).toBe('global');
  });

  it('without opts it behaves as before, and an empty opts object changes nothing', () => {
    const a = new BindingTable(defaults);
    const c = new BindingTable(defaults, {}, {});
    const d = new BindingTable(defaults, {}, { contexts: {} });
    expect(c.all()).toEqual(a.all());
    expect(d.all()).toEqual(a.all());
    a.set('preview.extra', [seq('ArrowLeft')]);
    expect(ctxOf(a, 'preview.extra')).toBe('global');
  });

  it('the table copies the map: later changes to the object have no effect', () => {
    const map: Record<string, string> = { 'preview.extra': 'preview' };
    const t = new BindingTable(defaults, {}, { contexts: map });
    map['preview.extra'] = 'other';
    t.set('preview.extra', [seq('x')]);
    expect(ctxOf(t, 'preview.extra')).toBe('preview');
  });

  it('inherited keys of the map are not read, and a command named like one stays global', () => {
    const t = new BindingTable([], {}, { contexts: {} });
    t.set('constructor', [seq('F2')]);
    t.set('toString', [seq('F3')]);
    expect(ctxOf(t, 'constructor')).toBe('global');
    expect(ctxOf(t, 'toString')).toBe('global');
    const proto = Object.create({ inherited: 'preview' }) as Record<string, string>;
    const t2 = new BindingTable([], {}, { contexts: proto });
    t2.set('inherited', [seq('F2')]);
    expect(ctxOf(t2, 'inherited')).toBe('global');
  });

  it('a map entry with a mapped command listed first does not duplicate it in all()', () => {
    const t = new BindingTable(defaults, { 'preview.side': ['Home'] }, { contexts });
    expect(t.all().filter((x) => x.command === 'preview.side')).toHaveLength(1);
    t.set('preview.extra', [seq('a')]);
    t.set('preview.extra', [seq('b')]);
    expect(t.all().filter((x) => x.command === 'preview.extra')).toHaveLength(1);
  });

  it('commandsFor filters by the mapped context', () => {
    const t = make({ 'preview.extra': ['ArrowLeft'] });
    expect(t.commandsFor(seq('ArrowLeft'), 'preview')).toEqual(['preview.extra']);
    expect(t.commandsFor(seq('ArrowLeft'), 'global')).toEqual(['nudge.left']);
    expect([...t.commandsFor(seq('ArrowLeft'))].sort()).toEqual(['nudge.left', 'preview.extra']);
  });

  it('a failed construction leaves nothing behind (no state to share)', () => {
    const bad = { contexts: { 'preview.side': 'other' } };
    expect(() => new BindingTable(defaults, {}, bad)).toThrow();
    expect(() => new BindingTable(defaults, {}, bad)).toThrow();
    expect(make().all()).toHaveLength(3);
  });
});

describe('reset before the first set (order bookkeeping)', () => {
  it('(a) no opts: reset of a never-bound command leaves it unbound, a later set lists it', () => {
    const t = new BindingTable([b('a', 'Ctrl+a')]);
    t.reset('x');
    expect(t.all().map((x) => x.command)).toEqual(['a']);
    t.set('x', [seq('F2')]);
    expect(t.all().find((x) => x.command === 'x')?.context).toBe('global');
    expect(t.commandsFor(seq('F2'))).toEqual(['x']);
    expect(t.overrides()).toEqual({ x: ['F2'] });
  });
  it('(b) with the map: the Tab conflict in preview is found', () => {
    const t = make();
    t.reset('preview.extra');
    expect(t.all().some((x) => x.command === 'preview.extra')).toBe(false);
    t.set('preview.extra', [seq('Tab')]);
    const c = findConflicts(t.all());
    expect(c).toHaveLength(1);
    expect(c[0]!.context).toBe('preview');
    expect([...c[0]!.commands].sort()).toEqual(['preview.extra', 'preview.side']);
  });
  it('(b) with the map: a matcher with [preview, global] runs preview.extra', () => {
    const t = make();
    t.reset('preview.extra');
    t.set('preview.extra', [seq('ArrowLeft')]);
    const m = createMatcher(() => t.all(), { contexts: () => ['preview', 'global'] });
    expect(m.feed(seq('ArrowLeft')[0]!)).toMatchObject({ type: 'run', command: 'preview.extra' });
  });
  it('(c) reset() of everything, then set of a new id, lists it', () => {
    const t = make();
    t.reset();
    t.set('new.cmd', [seq('F3')]);
    expect(t.all().find((x) => x.command === 'new.cmd')?.context).toBe('global');
    expect(t.commandsFor(seq('F3'))).toEqual(['new.cmd']);
  });
});
