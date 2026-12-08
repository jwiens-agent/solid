import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createMatcher,
  parseSequence,
  type Binding,
  type Chord,
  type MatchResult,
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
const preview: Binding[] = [
  b('p.up', 'ArrowUp', 'preview'),
  b('p.esc', 'Escape', 'preview'),
  b('p.enter', 'Enter', 'preview'),
  b('p.tab', 'Tab', 'preview'),
];

/** Feed several keys given as text; returns every result. */
function run(m: ReturnType<typeof createMatcher>, ...texts: string[]): MatchResult[] {
  return texts.map((t) => m.feed(ch(t)));
}

describe('matcher rule 1: immediate shortcuts', () => {
  it('runs modifier and single chords at once', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('Ctrl+z'))).toEqual({
      type: 'run',
      command: 'edit.undo',
      keys: [ch('Ctrl+z')],
    });
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ type: 'run', command: 'nudge.up' });
    expect(m.feed(ch('Shift+ArrowUp'))).toMatchObject({ type: 'run', command: 'nudge.upBig' });
  });
  it('gives none for an unbound modifier chord or named key', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('Ctrl+q'))).toEqual({ type: 'none' });
    expect(m.feed(ch('Delete'))).toEqual({ type: 'none' });
    expect(m.feed(null)).toEqual({ type: 'none' });
  });
  it('does not treat a multi-chord binding as an immediate shortcut', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('Shift+s'))).toEqual({ type: 'none' });
  });
});

describe('matcher rule 2: combos', () => {
  it('runs a unique complete combo at once', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('b'))).toMatchObject({ type: 'run', command: 'sel.b' });
    expect(m.pending()).toBeNull();
  });
  it('runs s r when r is typed', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('s')).type).toBe('pending');
    const r = m.feed(ch('r'));
    expect(r).toMatchObject({ type: 'run', command: 'sel.sr' });
    expect((r as { keys: Chord[] }).keys).toEqual(parseSequence('s r'));
    expect(m.pending()).toBeNull();
  });
});

describe('matcher rule 3: pending', () => {
  it('s alone is pending with complete s and candidates [s, s r]', () => {
    const m = createMatcher(() => base);
    const r = m.feed(ch('s'));
    expect(r).toMatchObject({ type: 'pending', complete: { command: 'sel.s' } });
    const p = r as Extract<MatchResult, { type: 'pending' }>;
    expect(p.candidates.map((c) => c.command)).toEqual(['sel.s', 'sel.sr']);
    expect(p.keys).toEqual(parseSequence('s'));
    expect(m.pending()).toEqual(p);
  });
  it('Enter runs the complete binding', () => {
    const m = createMatcher(() => base);
    m.feed(ch('s'));
    expect(m.feed(ch('Enter'))).toMatchObject({ type: 'run', command: 'sel.s' });
    expect(m.pending()).toBeNull();
  });
  it('g is pending; Enter gives enter-no-match and nothing runs', () => {
    const m = createMatcher(() => base);
    const g = m.feed(ch('g'));
    expect(g).toMatchObject({ type: 'pending', complete: null });
    expect(m.feed(ch('Enter'))).toEqual({ type: 'end', reason: 'enter-no-match' });
    expect(m.pending()).toBeNull();
  });
  it('s then x, and an unbound q, give no-match', () => {
    const m = createMatcher(() => base);
    m.feed(ch('s'));
    expect(m.feed(ch('x'))).toEqual({ type: 'end', reason: 'no-match' });
    expect(m.pending()).toBeNull();
    expect(m.feed(ch('q'))).toEqual({ type: 'end', reason: 'no-match' });
  });
  it('Backspace: g, Backspace is emptied; then g s runs', () => {
    const m = createMatcher(() => base);
    m.feed(ch('g'));
    expect(m.feed(ch('Backspace'))).toEqual({ type: 'end', reason: 'emptied' });
    expect(run(m, 'g', 's')[1]).toMatchObject({ type: 'run', command: 'sel.gs' });
  });
  it('Backspace removes only the last key when more are left', () => {
    const t = [b('x.abc', 'a b c'), b('x.abd', 'a b d')];
    const m = createMatcher(() => t);
    run(m, 'a', 'b');
    const r = m.feed(ch('Backspace'));
    expect(r).toMatchObject({ type: 'pending', keys: parseSequence('a') });
    expect(run(m, 'b', 'd')[1]).toMatchObject({ type: 'run', command: 'x.abd' });
  });
  it('Escape cancels without running the Escape binding', () => {
    const m = createMatcher(() => base);
    m.feed(ch('g'));
    expect(m.feed(ch('Escape'))).toEqual({ type: 'end', reason: 'cancelled' });
    expect(m.feed(ch('Escape'))).toMatchObject({ type: 'run', command: 'cancel' });
  });
  it('a named key or modifier chord ends the combo with no-match and runs nothing', () => {
    for (const k of ['ArrowUp', 'Ctrl+z', 'Shift+s', 'Tab', 'Delete', 'F1', 'Space', 'Alt+Enter']) {
      const m = createMatcher(() => base);
      m.feed(ch('g'));
      expect(m.feed(ch(k)), k).toEqual({ type: 'end', reason: 'no-match' });
      expect(m.pending()).toBeNull();
    }
  });
  it('Shift+Enter and Ctrl+Escape do not act as Enter and Escape', () => {
    const m = createMatcher(() => base);
    m.feed(ch('s'));
    expect(m.feed(ch('Shift+Enter'))).toEqual({ type: 'end', reason: 'no-match' });
    m.feed(ch('s'));
    expect(m.feed(ch('Ctrl+Escape'))).toEqual({ type: 'end', reason: 'no-match' });
  });
});

describe('matcher rule 4 and 9: no timeout, repeats, bare modifiers', () => {
  it('ignores repeat and null while pending, and returns the pending state', () => {
    const m = createMatcher(() => base);
    const first = m.feed(ch('g'));
    expect(m.feed(ch('g'), { repeat: true })).toEqual(first);
    expect(m.feed(null)).toEqual(first);
    expect(m.feed(ch('ArrowUp'), { repeat: true })).toEqual(first);
    expect(m.pending()).toEqual(first);
    expect(m.feed(ch('s'))).toMatchObject({ type: 'run', command: 'sel.gs' });
  });
  it('a repeat with nothing pending is handled as usual', () => {
    const m = createMatcher(() => base);
    expect(m.feed(ch('ArrowUp'), { repeat: true })).toMatchObject({ type: 'run' });
  });
  it('has no timeout: one hour on a fake clock changes nothing', () => {
    vi.useFakeTimers();
    const m = createMatcher(() => base);
    const first = m.feed(ch('g'));
    vi.advanceTimersByTime(3_600_000);
    expect(m.pending()).toEqual(first);
    expect(m.feed(ch('s'))).toMatchObject({ type: 'run', command: 'sel.gs' });
  });
});

describe('matcher rule 5: keys that never start a combo', () => {
  it('arrows, Esc, Delete, Backspace, Enter, Tab, Space and F1 never go pending', () => {
    const m = createMatcher(() => base);
    for (const k of ['ArrowDown', 'Escape', 'Delete', 'Backspace', 'Enter', 'Tab', 'Space', 'F1']) {
      const r = m.feed(ch(k));
      expect(r.type, k).not.toBe('pending');
      expect(m.pending(), k).toBeNull();
    }
    expect(m.feed(ch('ArrowUp')).type).toBe('run');
  });
  it('even a bogus binding that starts with a named key does not start a combo', () => {
    const bogus = [{ command: 'bad', keys: [ch('Tab'), ch('a')] }];
    const m = createMatcher(() => bogus);
    expect(m.feed(ch('Tab'))).toEqual({ type: 'none' });
  });
});

describe('matcher rule 11: live bindings', () => {
  it('honours bindings changed between keys', () => {
    let table = base;
    const m = createMatcher(() => table);
    expect(m.feed(ch('g')).type).toBe('pending');
    table = [b('new.gx', 'g x')];
    expect(m.feed(ch('x'))).toMatchObject({ type: 'run', command: 'new.gx' });
    table = [];
    expect(m.feed(ch('Ctrl+z'))).toEqual({ type: 'none' });
  });
  it('Enter after the bindings lost the complete binding gives enter-no-match', () => {
    let table = base;
    const m = createMatcher(() => table);
    m.feed(ch('s'));
    table = [b('x', 's r')];
    expect(m.feed(ch('Enter'))).toEqual({ type: 'end', reason: 'enter-no-match' });
  });
  it('cancel() drops a pending combo', () => {
    const m = createMatcher(() => base);
    m.feed(ch('g'));
    m.cancel();
    expect(m.pending()).toBeNull();
    expect(m.feed(ch('s'))).toMatchObject({ type: 'pending' });
  });
});

describe('matcher rule 12: contexts (D22)', () => {
  const all = [...base, ...preview];

  it('defaults to global only', () => {
    const m = createMatcher(() => all);
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'nudge.up' });
    expect(m.feed(ch('Tab'))).toEqual({ type: 'none' });
  });
  it('with only preview active, global bindings are invisible', () => {
    const m = createMatcher(() => all, { contexts: () => ['preview'] });
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'p.up' });
    expect(m.feed(ch('Escape'))).toMatchObject({ command: 'p.esc' });
    expect(m.feed(ch('Enter'))).toMatchObject({ command: 'p.enter' });
    expect(m.feed(ch('Tab'))).toMatchObject({ command: 'p.tab' });
    expect(m.feed(ch('Ctrl+z'))).toEqual({ type: 'none' });
    expect(m.feed(ch('b'))).toEqual({ type: 'end', reason: 'no-match' });
  });
  it('with preview then global, preview wins on shared keys and global still matches', () => {
    const m = createMatcher(() => all, { contexts: () => ['preview', 'global'] });
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'p.up' });
    expect(m.feed(ch('Ctrl+z'))).toMatchObject({ command: 'edit.undo' });
    expect(m.feed(ch('b'))).toMatchObject({ command: 'sel.b' });
  });
  it('the order of the active list decides, not the order of the bindings', () => {
    const m = createMatcher(() => [...preview, ...base], { contexts: () => ['global', 'preview'] });
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'nudge.up' });
  });
  it('reads the active contexts on each feed', () => {
    let ctx = ['global'];
    const m = createMatcher(() => all, { contexts: () => ctx });
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'nudge.up' });
    ctx = ['preview', 'global'];
    expect(m.feed(ch('ArrowUp'))).toMatchObject({ command: 'p.up' });
    ctx = ['global'];
    expect(m.feed(ch('Tab'))).toEqual({ type: 'none' });
  });
  it('combos in an inactive context are invisible', () => {
    const t = [b('only.preview', 'x y', 'preview')];
    const m = createMatcher(() => t);
    expect(m.feed(ch('x'))).toEqual({ type: 'end', reason: 'no-match' });
    const m2 = createMatcher(() => t, { contexts: () => ['preview'] });
    expect(m2.feed(ch('x')).type).toBe('pending');
  });
  it('a more specific context hides a shared combo key but not other global ones', () => {
    const t = [b('g.s', 'g s'), b('p.s', 'g s', 'preview'), b('g.t', 'g t')];
    const m = createMatcher(() => t, { contexts: () => ['preview', 'global'] });
    expect(run(m, 'g', 's')[1]).toMatchObject({ command: 'p.s' });
    expect(run(m, 'g', 't')[1]).toMatchObject({ command: 'g.t' });
  });
  it('an empty or invalid active list matches nothing, and a non-array falls back to global', () => {
    expect(createMatcher(() => all, { contexts: () => [] }).feed(ch('Ctrl+z'))).toEqual({
      type: 'none',
    });
    const odd = createMatcher(() => all, { contexts: () => undefined as unknown as string[] });
    expect(odd.feed(ch('Ctrl+z')).type).toBe('run');
  });
  it('while a combo is pending, a context change applies to the next key', () => {
    let ctx = ['global'];
    const t = [b('g.s', 'g s'), b('p.q', 'g q', 'preview')];
    const m = createMatcher(() => t, { contexts: () => ctx });
    m.feed(ch('g'));
    ctx = ['preview'];
    expect(m.feed(ch('q'))).toMatchObject({ type: 'run', command: 'p.q' });
  });
});

describe('copies and robustness', () => {
  it('results are copies: changing them or the input bindings does not touch the matcher', () => {
    const table: Binding[] = [b('a.b', 'a b'), b('a', 'a')];
    const m = createMatcher(() => table);
    const r = m.feed(ch('a')) as Extract<MatchResult, { type: 'pending' }>;
    r.keys[0]!.key = 'z';
    r.candidates[0]!.keys[0]!.key = 'z';
    r.candidates[0]!.command = 'hacked';
    r.complete!.command = 'hacked';
    const p = m.pending()!;
    expect(p.keys).toEqual(parseSequence('a'));
    p.candidates.length = 0;
    expect(m.pending()!.candidates).toHaveLength(2);
    expect(m.feed(ch('b'))).toMatchObject({ type: 'run', command: 'a.b' });
    expect(table[0]!.command).toBe('a.b');
    expect(table[0]!.keys[0]!.key).toBe('a');
  });
  it('the run result does not alias the fed chord', () => {
    const m = createMatcher(() => base);
    const c = ch('Ctrl+z');
    const r = m.feed(c) as Extract<MatchResult, { type: 'run' }>;
    c.key = 'x';
    expect(r.keys[0]!.key).toBe('z');
  });
  it('ignores malformed bindings instead of throwing', () => {
    const t = [
      { command: 'bad1', keys: [] },
      { command: 'bad2', keys: [{ ...ch('a'), key: '?' }] },
      b('good', 'b'),
    ];
    const m = createMatcher(() => t);
    expect(m.feed(ch('b'))).toMatchObject({ command: 'good' });
  });
  it('a throwing getBindings leaves a pending combo untouched', () => {
    let boom = false;
    const m = createMatcher(() => {
      if (boom) throw new Error('x');
      return base;
    });
    m.feed(ch('g'));
    boom = true;
    expect(() => m.feed(ch('s'))).toThrow();
    boom = false;
    expect(m.pending()).toMatchObject({ keys: parseSequence('g') });
    expect(m.feed(ch('s'))).toMatchObject({ command: 'sel.gs' });
  });
  it('command ids such as __proto__ and constructor work', () => {
    const t = [b('__proto__', 'a'), b('constructor', 'Ctrl+k')];
    const m = createMatcher(() => t);
    expect(m.feed(ch('a'))).toMatchObject({ command: '__proto__' });
    expect(m.feed(ch('Ctrl+k'))).toMatchObject({ command: 'constructor' });
  });
  it('a context named like an inherited key is not active unless listed', () => {
    const t = [b('x', 'Ctrl+k', 'constructor'), b('y', 'Ctrl+j', 'toString')];
    const m = createMatcher(() => t);
    expect(m.feed(ch('Ctrl+k'))).toEqual({ type: 'none' });
    expect(m.feed(ch('Ctrl+j'))).toEqual({ type: 'none' });
  });
});

describe('matcher input hygiene (classify filter, non-array keys)', () => {
  it('an invalid combo binding is skipped: g is no-match, nothing runs', () => {
    const m = createMatcher(() => [
      { command: 'bad', keys: [ch('g'), ch('Ctrl+s')] },
      { command: 'bad2', keys: [ch('Shift+s'), ch('r')] },
      b('ok', 'Ctrl+z'),
    ]);
    expect(m.feed(ch('g'))).toEqual({ type: 'end', reason: 'no-match' });
    expect(m.pending()).toBeNull();
    expect(m.feed(ch('Ctrl+z'))).toMatchObject({ type: 'run', command: 'ok' });
  });
  it('a binding whose keys is not an array is skipped without throwing', () => {
    const bad = [
      { command: 'x' },
      { command: 'y', keys: 'a' },
      { command: 'z', keys: null },
    ] as unknown as Binding[];
    const m = createMatcher(() => [...bad, ...base]);
    expect(() => m.feed(ch('Ctrl+z'))).not.toThrow();
    expect(m.feed(ch('Ctrl+z'))).toMatchObject({ type: 'run', command: 'edit.undo' });
    expect(m.feed(ch('b'))).toMatchObject({ type: 'run', command: 'sel.b' });
  });
});
