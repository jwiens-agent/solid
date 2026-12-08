import { afterEach, describe, expect, it, vi } from 'vitest';
import { BindingTable, createMatcher, parseSequence, type Binding } from '../src/index.js';

const seq = (s: string) => parseSequence(s);
const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: seq(keys),
  ...(context ? { context } : {}),
});

afterEach(() => {
  vi.useRealTimers();
});

describe('tester T4 round 1: required changes 1-4', () => {
  it('1a no opts: reset("x") then set("x") lists x in global; overrides and all() agree', () => {
    const t = new BindingTable([b('a', 'Ctrl+a')]);
    t.reset('x');
    t.set('x', [seq('Ctrl+b')]);
    expect(t.all().map((x) => x.command)).toEqual(['a', 'x']);
    expect(t.all().find((x) => x.command === 'x')?.context).toBe('global');
    expect(t.commandsFor(seq('Ctrl+b'))).toEqual(['x']);
    expect(Object.keys(t.overrides())).toEqual(['x']);
  });
  it('1a no opts: a command set twice is listed once', () => {
    const t = new BindingTable([b('a', 'Ctrl+a')]);
    t.reset('x');
    t.set('x', [seq('Ctrl+b')]);
    t.set('x', [seq('Ctrl+c')]);
    expect(t.all().filter((x) => x.command === 'x')).toHaveLength(1);
  });
  it('1c reset() then set of a new id with the map lists it once and in order', () => {
    const t = new BindingTable([b('a', 'Ctrl+a')], undefined, { contexts: { 'p.x': 'preview' } });
    t.reset();
    t.set('p.x', [seq('ArrowLeft')]);
    t.set('new', [seq('F4')]);
    const all = t.all();
    expect(all.map((x) => x.command)).toEqual(expect.arrayContaining(['a', 'p.x', 'new']));
    expect(all.filter((x) => x.command === 'p.x')).toHaveLength(1);
    expect(all.find((x) => x.command === 'p.x')?.context).toBe('preview');
  });
  it('1b reset of never-bound mapped command, then set ArrowLeft: preview matcher runs it, global-only does not', () => {
    const t = new BindingTable([b('g.a', 'Ctrl+a')], undefined, {
      contexts: { 'p.x': 'preview' },
    });
    t.reset('p.x');
    t.set('p.x', [seq('ArrowLeft')]);
    const pv = createMatcher(() => t.all(), { contexts: () => ['preview', 'global'] });
    expect(pv.feed(seq('ArrowLeft')[0]!)).toMatchObject({ type: 'run', command: 'p.x' });
    const gl = createMatcher(() => t.all());
    expect(gl.feed(seq('ArrowLeft')[0]!)).toEqual({ type: 'none' });
  });
  it('2 no timeout: a pending combo survives 1 h of fake time and a fake setTimeout queue', () => {
    vi.useFakeTimers();
    const m = createMatcher(() => [b('gs', 'g s')]);
    const first = m.feed(seq('g')[0]!);
    vi.advanceTimersByTime(3_600_000);
    expect(vi.getTimerCount()).toBe(0);
    expect(m.pending()).toEqual(first);
    expect(m.feed(seq('s')[0]!)).toMatchObject({ type: 'run', command: 'gs' });
  });
  it('3 invalid binding next to valid ones: g ends no-match and a valid combo still works', () => {
    const m = createMatcher(() => [
      { command: 'bad', keys: [...seq('g'), ...seq('Ctrl+s')] },
      b('ok', 'x y'),
    ]);
    expect(m.feed(seq('g')[0]!)).toEqual({ type: 'end', reason: 'no-match' });
    expect(m.feed(seq('x')[0]!)).toMatchObject({ type: 'pending' });
    expect(m.feed(seq('y')[0]!)).toMatchObject({ type: 'run', command: 'ok' });
  });
  it('4 non-array keys (undefined, string, number, object) are skipped, valid ones run', () => {
    const bad = [
      { command: 'a' },
      { command: 'b', keys: 'Ctrl+z' },
      { command: 'c', keys: 5 },
      { command: 'd', keys: {} },
    ] as unknown as Binding[];
    const m = createMatcher(() => [...bad, b('ok', 'Ctrl+z')]);
    let r: unknown;
    expect(() => (r = m.feed(seq('Ctrl+z')[0]!))).not.toThrow();
    expect(r).toMatchObject({ type: 'run', command: 'ok' });
  });
});
