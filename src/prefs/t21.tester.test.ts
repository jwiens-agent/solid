// Independent tester cases for T21 (AC1-AC4), written from the plan, not from the developer's tests.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installUiPort, createNullUiPort } from '../core/context';
import * as history from '../core/history';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import '../features/prefs/commands';
import '../features/grid/commands';
import '../features/units/commands';
import { initialStateFromPrefs } from './project';
import { builtInPrefs, parsePrefs, serializePrefs } from './schema';
import { loadPrefs, PREFS_KEY, startPrefsSaver } from './storage';

const run = (id: string, args?: unknown) => registry.run(id, args);

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  installUiPort({ ...createNullUiPort(), openDialog: vi.fn(), focusField: vi.fn() });
});

describe('T21 AC1 schema', () => {
  it('round-trips', () => {
    const p = { ...builtInPrefs(), units: 'SI' as const, gridSize: 0.5, snap: false };
    p.gestures = { orbit: ['Alt+Right'], pan: ['Ctrl+Shift+Left'] };
    const r = parsePrefs(serializePrefs(p));
    expect(r.problems).toEqual([]);
    expect(r.prefs).toEqual(p);
  });
  it.each([
    ['{"format":"solid-prefs","version":1,"units":"furlongs"}'],
    ['{"format":"solid-prefs","version":1,"gridSize":0}'],
    ['{"format":"solid-prefs","version":1,"gridSize":-2}'],
    ['{"format":"solid-prefs","version":1,"snap":"yes"}'],
    ['{"format":"solid-prefs","version":1,"gestures":{"orbit":["Left"]}}'],
    ['{"format":"solid-prefs","version":1,"gestures":{"fly":["Alt+Right"]}}'],
  ])('invalid field %s takes its default with a message', (text) => {
    const r = parsePrefs(text);
    expect(r.problems.length).toBeGreaterThan(0);
    expect(r.prefs).toEqual(builtInPrefs());
  });
  it('keeps valid fields beside an invalid one', () => {
    const r = parsePrefs('{"format":"solid-prefs","version":1,"units":"SI","gridSize":-1}');
    expect(r.prefs.units).toBe('SI');
    expect(r.prefs.gridSize).toBe(builtInPrefs().gridSize);
  });
  it.each([
    ['{nope'],
    ['null'],
    ['[]'],
    ['{"format":"x","version":1}'],
    ['{"format":"solid-prefs","version":2}'],
  ])('whole-file problem %s gives defaults and a message, no throw', (text) => {
    const r = parsePrefs(text);
    expect(r.prefs).toEqual(builtInPrefs());
    expect(r.problems.length).toBeGreaterThan(0);
  });
  it('defaults are IP, 0.3048 m, snap on', () => {
    expect(builtInPrefs()).toMatchObject({ units: 'IP', gridSize: 0.3048, snap: true });
  });
  it('loadPrefs survives a throwing storage', () => {
    const s = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('y');
      },
    };
    const r = loadPrefs(s as never);
    expect(r.prefs).toEqual(builtInPrefs());
    expect(r.problems.length).toBe(1);
  });
});

describe('T21 AC2 commands', () => {
  it('change settings and prefs together with no undo step', () => {
    run('units.toggle');
    run('grid.setSize', { size: 0.5 });
    run('grid.toggleSnap');
    const s = getState();
    expect(s.project.settings).toMatchObject({ units: 'SI', gridSize: 0.5, snap: false });
    expect(s.prefs).toMatchObject({ units: 'SI', gridSize: 0.5, snap: false });
    expect(history.canUndo()).toBe(false);
  });
  it.each([[0], [-1], [NaN]])('grid.setSize refuses %s', (size) => {
    const before = getState();
    expect(run('grid.setSize', { size })).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(getState()).toBe(before);
  });
});

describe('T21 AC3 gestures', () => {
  it.each([['Left'], ['Right']])('refuses plain %s citing R4.4', (c) => {
    const r = run('prefs.setGestures', { gesture: 'orbit', chords: [c] });
    expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(r.message).toContain('R4.4');
  });
  it('refuses a conflict, then accepts Middle once pan moved; settings untouched', () => {
    expect(run('prefs.setGestures', { gesture: 'orbit', chords: ['Middle'] }).ran).toBe(false);
    const project = getState().project;
    expect(run('prefs.setGestures', { gesture: 'pan', chords: ['Alt+Shift+Left'] }).ran).toBe(true);
    expect(run('prefs.setGestures', { gesture: 'orbit', chords: ['Middle'] }).ran).toBe(true);
    expect(run('prefs.setGestures', { gesture: 'zoom', chords: ['Ctrl+Shift+Left'] }).ran).toBe(
      true,
    );
    expect(getState().project).toBe(project);
    run('prefs.resetGestures');
    expect(getState().prefs.gestures).toEqual({});
    expect(getState().project).toBe(project);
  });
  it('accepts Alt+Right', () => {
    expect(run('prefs.setGestures', { gesture: 'orbit', chords: ['Alt+Right'] }).ran).toBe(true);
  });
});

describe('T21 AC4 startup and saver', () => {
  it('initial state follows stored prefs and defaults', () => {
    const stored = { ...builtInPrefs(), units: 'SI' as const, gridSize: 0.5, snap: false };
    expect(initialStateFromPrefs(stored).project.settings).toMatchObject({
      units: 'SI',
      gridSize: 0.5,
      snap: false,
    });
    expect(initialStateFromPrefs(builtInPrefs()).project.settings).toMatchObject({
      units: 'IP',
      gridSize: 0.3048,
      snap: true,
    });
  });
  it('saver writes only prefs key, only on change, and never throws', () => {
    const calls: string[] = [];
    let prefs = builtInPrefs();
    let l: () => void = () => {};
    const notify = vi.fn();
    startPrefsSaver({
      getPrefs: () => prefs,
      subscribe: (f) => ((l = f), () => {}),
      storage: {
        getItem: () => null,
        setItem: (k: string) => {
          calls.push(k);
          throw new Error('full');
        },
      },
      notify,
    });
    l();
    expect(calls).toEqual([]); // unchanged: no write
    prefs = { ...prefs, snap: false };
    l();
    prefs = { ...prefs, units: 'SI' };
    l();
    expect(calls).toEqual([PREFS_KEY, PREFS_KEY].slice(0, calls.length));
    expect(calls.every((k) => k === PREFS_KEY)).toBe(true);
    expect(calls.length).toBeGreaterThan(0);
    expect(notify).toHaveBeenCalledTimes(1);
  });
});
