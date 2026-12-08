import { describe, expect, it } from 'vitest';
import {
  BindingTable,
  browserReserved,
  chordFromEvent,
  classify,
  findConflicts,
  formatSequence,
  parseSequence,
  sequenceEquals,
  type Binding,
} from '../src/index.js';

const ev = (o: Record<string, unknown>) =>
  chordFromEvent({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...o } as never);
const f = (t: string) => formatSequence(parseSequence(t));
const b = (command: string, keys: string, context?: string): Binding => ({
  command,
  keys: parseSequence(keys),
  ...(context ? { context } : {}),
});

describe('tester T3 AC1 chordFromEvent', () => {
  it('Option+S gives Alt+s', () => {
    expect(formatSequence([ev({ code: 'KeyS', key: 'ß', altKey: true })!])).toBe('Alt+s');
  });
  it('Ctrl+Shift+Z', () => {
    expect(formatSequence([ev({ code: 'KeyZ', key: 'Z', ctrlKey: true, shiftKey: true })!])).toBe(
      'Ctrl+Shift+z',
    );
  });
  it('digits and numpad digits', () => {
    expect(formatSequence([ev({ code: 'Digit1', key: '1' })!])).toBe('1');
    expect(formatSequence([ev({ code: 'Numpad1', key: '1' })!])).toBe('1');
  });
  it.each(['Shift', 'Control', 'Alt', 'Meta'])('bare %s is null', (key) => {
    expect(ev({ code: key + 'Left', key })).toBeNull();
  });
  it('named keys', () => {
    expect(formatSequence([ev({ code: 'ArrowUp', key: 'ArrowUp', shiftKey: true })!])).toBe(
      'Shift+ArrowUp',
    );
    expect(formatSequence([ev({ code: 'Space', key: ' ' })!])).toBe('Space');
    expect(formatSequence([ev({ code: 'F2', key: 'F2' })!])).toBe('F2');
    expect(formatSequence([ev({ code: 'Escape', key: 'Escape' })!])).toBe('Escape');
  });
  it('punctuation is unsupported (null)', () => {
    expect(ev({ code: 'Comma', key: ',' })).toBeNull();
  });
});

describe('tester T3 AC2 classify', () => {
  it.each([
    ['Ctrl+Z', 'modifier'],
    ['Alt+1', 'modifier'],
    ['s r', 'combo'],
    ['b', 'combo'],
    ['g s 1', 'combo'],
    ['Delete', 'single'],
    ['Shift+ArrowUp', 'single'],
    ['F2', 'single'],
    ['PageUp', 'single'],
  ])('%s is %s', (t, kind) => {
    expect(classify(parseSequence(t))).toEqual({ kind });
  });
  it.each([
    'Ctrl+a b',
    'a Shift+b',
    'Ctrl+,',
    ',',
    '',
    'Shift',
    'Ctrl+Ctrl+a',
    'F13',
    'Foo+a',
    'a Delete',
  ])('rejects %j', (t) => {
    expect(() => parseSequence(t)).toThrow();
  });
  it('classify of empty and Shift-alone chord object', () => {
    expect(classify([])).toHaveProperty('error');
    expect(
      classify([{ key: 'Shift', ctrl: false, alt: false, shift: true, meta: false } as never]),
    ).toHaveProperty('error');
  });
});

describe('tester T3 AC3 round trip', () => {
  it.each([
    'Ctrl+z',
    's r',
    'b',
    'Delete',
    'Shift+ArrowUp',
    'F2',
    'Ctrl+Alt+Shift+Meta+k',
    'g s 1',
  ])('%s', (t) => {
    const s = parseSequence(t);
    expect(sequenceEquals(parseSequence(formatSequence(s)), s)).toBe(true);
    expect(formatSequence(s)).toBe(t);
  });
  it('case-insensitive and canonical order', () => {
    expect(f('SHIFT+CTRL+Z')).toBe('Ctrl+Shift+z');
    expect(f('meta+alt+ctrl+shift+K')).toBe('Ctrl+Alt+Shift+Meta+k');
    expect(f('S R')).toBe('s r');
    expect(f('shift+arrowup')).toBe('Shift+ArrowUp');
  });
});

describe('tester T3 AC4 BindingTable', () => {
  const defaults = [
    b('edit.undo', 'Ctrl+z'),
    b('edit.redo', 'Ctrl+y'),
    b('nudge.left', 'ArrowLeft'),
    b('paste.side.left', 'ArrowLeft', 'pastePreview'),
  ];
  const ks = (t: BindingTable, id: string) => t.forCommand(id).map(formatSequence);
  it('set / reset one / reset all / overrides diff only', () => {
    const t = new BindingTable(defaults);
    expect(t.overrides()).toEqual({});
    t.set('edit.undo', [parseSequence('Ctrl+u')]);
    t.set('edit.redo', [parseSequence('Ctrl+y')]); // same as default: no override
    expect(t.overrides()).toEqual({ 'edit.undo': ['Ctrl+u'] });
    t.set('nudge.left', [parseSequence('a')]);
    t.reset('edit.undo');
    expect(ks(t, 'edit.undo')).toEqual(['Ctrl+z']);
    expect(t.overrides()).toEqual({ 'nudge.left': ['a'] });
    t.reset();
    expect(t.overrides()).toEqual({});
    expect(ks(t, 'nudge.left')).toEqual(['ArrowLeft']);
  });
  it('[] unbinds and persists as []', () => {
    const t = new BindingTable(defaults);
    t.set('edit.undo', []);
    expect(ks(t, 'edit.undo')).toEqual([]);
    expect(t.overrides()).toEqual({ 'edit.undo': [] });
    expect(new BindingTable(defaults, t.overrides()).forCommand('edit.undo')).toEqual([]);
  });
  it('default added after overrides were saved applies', () => {
    const saved = new BindingTable(defaults);
    saved.set('edit.undo', [parseSequence('Ctrl+u')]);
    const o = saved.overrides();
    const t = new BindingTable([...defaults, b('view.zoom', 'Ctrl+1')], o);
    expect(ks(t, 'edit.undo')).toEqual(['Ctrl+u']);
    expect(ks(t, 'view.zoom')).toEqual(['Ctrl+1']);
  });
  it('set keeps context; commandsFor filters by context', () => {
    const t = new BindingTable(defaults);
    t.set('paste.side.left', [parseSequence('ArrowRight')]);
    const ctx = t.all().find((x) => x.command === 'paste.side.left')!.context;
    expect(ctx).toBe('pastePreview');
    t.reset('paste.side.left');
    const left = parseSequence('ArrowLeft');
    expect(t.commandsFor(left, 'global')).toEqual(['nudge.left']);
    expect(t.commandsFor(left, 'pastePreview')).toEqual(['paste.side.left']);
    expect(t.commandsFor(left).sort()).toEqual(['nudge.left', 'paste.side.left']);
  });
  it('unknown command bound by set lives in global', () => {
    const t = new BindingTable(defaults);
    t.set('new.cmd', [parseSequence('q')]);
    expect(t.commandsFor(parseSequence('q'), 'global')).toEqual(['new.cmd']);
    expect(t.overrides()).toEqual({ 'new.cmd': ['q'] });
  });
  it('forCommand returns copies', () => {
    const t = new BindingTable(defaults);
    t.forCommand('edit.undo')[0]![0]!.key = 'x';
    expect(ks(t, 'edit.undo')).toEqual(['Ctrl+z']);
  });
});

describe('tester T3 AC5 conflicts', () => {
  it('same keys, two commands, same context', () => {
    const c = findConflicts([b('a.one', 'Ctrl+k'), b('a.two', 'Ctrl+k')]);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ context: 'global', commands: ['a.one', 'a.two'] });
  });
  it('conflict inside a non-global context', () => {
    const c = findConflicts([b('x', 'Tab', 'p'), b('y', 'Tab', 'p')]);
    expect(c).toHaveLength(1);
    expect(c[0]!.context).toBe('p');
  });
  it('not conflicts', () => {
    expect(findConflicts([b('a', 's'), b('b', 's r')])).toEqual([]);
    expect(findConflicts([b('a', 'Ctrl+k'), b('a', 'Ctrl+k')])).toEqual([]);
    expect(
      findConflicts([
        b('nudge.left', 'ArrowLeft'),
        b('paste.side.left', 'ArrowLeft', 'pastePreview'),
      ]),
    ).toEqual([]);
  });
  it('browserReserved', () => {
    expect(browserReserved(parseSequence('Ctrl+W'))).toBe(true);
    expect(browserReserved(parseSequence('Ctrl+Tab'))).toBe(true);
    expect(browserReserved(parseSequence('Ctrl+S'))).toBe(false);
    expect(browserReserved(parseSequence('Alt+N'))).toBe(false);
    expect(browserReserved(parseSequence('w r'))).toBe(false);
  });
});
