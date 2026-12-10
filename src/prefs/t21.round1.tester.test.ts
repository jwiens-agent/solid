// Tester cases for T21 fix round 1 (independent of the developer's round1.test.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installUiPort, createNullUiPort, createContext } from '../core/context';
import * as history from '../core/history';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore, subscribe } from '../core/store';
import { parsePrefs, serializePrefs } from './schema';
import { startPrefsSaver } from './storage';
import '../features/prefs/commands';
import '../features/units/commands';

const run = (id: string, args?: unknown) => registry.run(id, args);
const notify = vi.fn();
let writes: string[] = [];
let pubs = 0;
let stops: (() => void)[] = [];

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  notify.mockClear();
  installUiPort({ ...createNullUiPort(), notify });
  writes = [];
  pubs = 0;
  stops.push(
    startPrefsSaver({
      getPrefs: () => getState().prefs,
      subscribe,
      storage: { getItem: () => null, setItem: (_k: string, v: string) => void writes.push(v) },
      notify: () => {},
    }),
  );
  stops.push(subscribe(() => void pubs++));
});
afterEach(() => {
  for (const s of stops) s();
  stops = [];
});

describe('T21 round 1 (tester)', () => {
  it('R1: default-equal list restores default; stored record has no orbit key', () => {
    run('prefs.setGestures', { gesture: 'orbit', chords: ['Alt+Right'] });
    run('prefs.setGestures', { gesture: 'orbit', chords: ['Shift+Middle'] });
    expect(getState().prefs.gestures).toEqual({});
    expect(JSON.parse(writes[writes.length - 1]!).gestures).toEqual({});
  });
  it('R1b: empty list unbinds and survives a save/parse round trip', () => {
    run('prefs.setGestures', { gesture: 'orbit', chords: [] });
    expect(getState().prefs.gestures).toEqual({ orbit: [] });
    expect(parsePrefs(serializePrefs(getState().prefs)).prefs.gestures).toEqual({ orbit: [] });
  });
  it('R2: reset of pan is refused when it would conflict; nothing changes', () => {
    run('prefs.setGestures', { gesture: 'pan', chords: ['Alt+Shift+Left'] });
    run('prefs.setGestures', { gesture: 'orbit', chords: ['Middle'] });
    const s = getState();
    const w = writes.length;
    const r = run('prefs.resetGestures', { gesture: 'pan' });
    expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(r.message).toContain('orbit');
    expect(getState()).toBe(s);
    expect(writes.length).toBe(w);
  });
  it('R2b: run() on a conflict notifies and does not call setPrefs', () => {
    run('prefs.setGestures', { gesture: 'pan', chords: ['Alt+Shift+Left'] });
    run('prefs.setGestures', { gesture: 'orbit', chords: ['Middle'] });
    const setPrefs = vi.fn();
    registry
      .get('prefs.resetGestures')!
      .run({ state: getState(), ui: { notify }, setPrefs } as never, { gesture: 'pan' });
    expect(setPrefs).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledTimes(1);
  });
  it('R2c: non-conflicting single reset still works; reset all works', () => {
    run('prefs.setGestures', { gesture: 'pan', chords: ['Alt+Shift+Left'] });
    expect(run('prefs.resetGestures', { gesture: 'pan' }).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({});
    run('prefs.setGestures', { gesture: 'pan', chords: ['Alt+Shift+Left'] });
    run('prefs.setGestures', { gesture: 'orbit', chords: ['Middle'] });
    expect(run('prefs.resetGestures', {}).ran).toBe(true);
  });
  it('R3: mixed apply = one publication, one write with final record, no undo', () => {
    const r = run('prefs.apply', {
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      gestures: { orbit: ['Alt+Right'] },
    });
    expect(r.ran).toBe(true);
    expect(pubs).toBe(1);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]!)).toMatchObject({
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      gestures: { orbit: ['Alt+Right'] },
    });
    expect(history.canUndo()).toBe(false);
  });
  it('R3b: rejected apply gives zero publications and writes', () => {
    expect(run('prefs.apply', { units: 'SI', gridSize: 0 }).ran).toBe(false);
    expect([pubs, writes.length]).toEqual([0, 0]);
  });
  it('R3c: setProjectSettings(patch) alone leaves gestures; with extra merges in one replace', () => {
    const ctx = createContext();
    run('prefs.setGestures', { gesture: 'pan', chords: ['Alt+Shift+Left'] });
    pubs = 0;
    ctx.setProjectSettings({ snap: false });
    expect(getState().prefs.gestures).toEqual({ pan: ['Alt+Shift+Left'] });
    expect(pubs).toBe(1);
    ctx.setProjectSettings({ units: 'SI' }, { gestures: { orbit: ['Alt+Right'] } });
    expect(getState().prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
    expect(getState().project.settings.units).toBe('SI');
    expect(pubs).toBe(2);
  });
});
