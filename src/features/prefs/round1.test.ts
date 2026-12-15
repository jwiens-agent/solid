// Fix round 1 for T21: default restore, reset conflicts, single publication and write.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatGestureChord } from '@solid/keymap';
import { installUiPort, createNullUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore, subscribe } from '../../core/store';
import { gestureTable } from '../../prefs/gestures';
import { builtInPrefs, parsePrefs, serializePrefs } from '../../prefs/schema';
import { startPrefsSaver } from '../../prefs/storage';
import './commands';
import '../units/commands';

const run = (id: string, args?: unknown) => registry.run(id, args);
const notify = vi.fn();
let writes: string[] = [];
let publications = 0;
let stops: (() => void)[] = [];
afterEach(() => {
  for (const stop of stops) stop();
  stops = [];
});

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  notify.mockClear();
  installUiPort({ ...createNullUiPort(), notify });
  writes = [];
  publications = 0;
  stops.push(
    startPrefsSaver({
      getPrefs: () => getState().prefs,
      subscribe,
      storage: { getItem: () => null, setItem: (_k: string, v: string) => void writes.push(v) },
      notify: () => {},
    }),
  );
  stops.push(subscribe(() => void publications++));
});

const effective = (id: string) =>
  gestureTable(getState().prefs)
    .forGesture(id)
    .map((c) => formatGestureChord(c));

describe('prefs.setGestures with the default list restores the default', () => {
  it('orbit → Alt+Right → Shift+Middle leaves no orbit override', () => {
    expect(run('prefs.setGestures', { gesture: 'orbit', chords: ['Alt+Right'] }).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
    expect(run('prefs.setGestures', { gesture: 'orbit', chords: ['Shift+Middle'] }).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({});
    expect(Object.keys(getState().prefs.gestures)).not.toContain('orbit');
    expect(effective('orbit')).toEqual(['Shift+Middle']);
  });

  it('an explicit empty list still unbinds', () => {
    run('prefs.setGestures', { gesture: 'orbit', chords: [] });
    expect(getState().prefs.gestures).toEqual({ orbit: [] });
    expect(effective('orbit')).toHaveLength(0);
  });
});

describe('prefs.resetGestures { gesture } never creates a conflict', () => {
  function conflictSetup() {
    expect(run('prefs.setGestures', { gesture: 'pan', chords: ['Alt+Shift+Left'] }).ran).toBe(true);
    expect(run('prefs.setGestures', { gesture: 'orbit', chords: ['Middle'] }).ran).toBe(true);
  }

  it('refuses with bad-args and changes nothing (state and storage)', () => {
    conflictSetup();
    const before = getState();
    const writesBefore = writes.length;
    const pubBefore = publications;
    const r = run('prefs.resetGestures', { gesture: 'pan' });
    expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(r.message).toContain('orbit');
    expect(r.message).toMatch(/reset all|rebind/i);
    expect(getState()).toBe(before);
    expect(writes).toHaveLength(writesBefore);
    expect(publications).toBe(pubBefore);
  });

  it('reports through ui.notify when run is reached with a conflict', () => {
    conflictSetup();
    const before = getState();
    const cmd = registry.get('prefs.resetGestures')!;
    // Skip parseArgs, as a caller holding stale parsed args would.
    cmd.run(
      {
        state: getState(),
        ui: { notify },
        setPrefs: () => {
          throw new Error('must not be called');
        },
      } as never,
      { gesture: 'pan' },
    );
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]?.[0]).toContain('orbit');
    expect(getState()).toBe(before);
  });

  it('reset all stays unconditional and resolves the conflict', () => {
    conflictSetup();
    expect(run('prefs.resetGestures', {}).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({});
  });

  it('after a refusal, rebinding orbit first lets the reset through', () => {
    conflictSetup();
    run('prefs.resetGestures', { gesture: 'pan' });
    run('prefs.setGestures', { gesture: 'orbit', chords: ['Shift+Middle'] });
    expect(run('prefs.resetGestures', { gesture: 'pan' }).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({});
  });

  it('every accepted sequence of set and reset round-trips through the saved record', () => {
    const gestures = ['pan', 'orbit', 'zoom'];
    const pool = [
      ['Middle'],
      ['Shift+Middle'],
      ['Ctrl+Middle'],
      ['Alt+Right'],
      ['Alt+Shift+Left'],
      [],
    ];
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 300; i++) {
      const g = gestures[rnd(3)];
      if (rnd(3) === 0) run('prefs.resetGestures', rnd(2) ? { gesture: g } : {});
      else run('prefs.setGestures', { gesture: g, chords: pool[rnd(pool.length)] });
      const parsed = parsePrefs(serializePrefs(getState().prefs));
      expect(parsed.problems).toEqual([]);
      expect(parsed.prefs.gestures).toEqual(getState().prefs.gestures);
    }
  });
});

describe('mixed prefs.apply publishes once and writes once (§3.11)', () => {
  const mixed = { units: 'SI', gridSize: 0.5, snap: false, gestures: { orbit: ['Alt+Right'] } };

  it('one store notification and one write, holding the final draft', () => {
    expect(run('prefs.apply', mixed).ran).toBe(true);
    expect(publications).toBe(1);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]!)).toMatchObject({
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      gestures: { orbit: ['Alt+Right'] },
    });
    expect(history.canUndo()).toBe(false);
    expect(getState().project.settings).toEqual({ units: 'SI', gridSize: 0.5, snap: false });
  });

  it.each([
    ['without gestures', { units: 'SI', projection: 'orthographic' }],
    [
      'with gestures',
      { units: 'SI', projection: 'orthographic', gestures: { orbit: ['Alt+Right'] } },
    ],
  ])('settings and projection together %s: one publication, one write', (_n, args) => {
    expect(run('prefs.apply', args).ran).toBe(true);
    expect(publications).toBe(1);
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0]!)).toMatchObject({ units: 'SI', projection: 'orthographic' });
    expect(getState().prefs.projection).toBe('orthographic');
    expect(getState().project.settings).not.toHaveProperty('projection');
  });

  it('gestures only, and settings only, are one publication each', () => {
    run('prefs.apply', { gestures: { orbit: ['Alt+Right'] } });
    expect([publications, writes.length]).toEqual([1, 1]);
    run('prefs.apply', { snap: false });
    expect([publications, writes.length]).toEqual([2, 2]);
  });

  it('a rejected apply gives no publication and no write', () => {
    expect(run('prefs.apply', { ...mixed, gridSize: -1 }).ran).toBe(false);
    expect(run('prefs.apply', { ...mixed, gestures: { orbit: ['Middle'] } }).ran).toBe(false);
    expect([publications, writes.length]).toEqual([0, 0]);
  });
});

describe('setProjectSettings(patch, prefsExtra) is additive', () => {
  it('without prefsExtra it behaves as before and keeps the gestures', () => {
    run('prefs.setGestures', { gesture: 'orbit', chords: ['Alt+Right'] });
    run('units.toggle');
    expect(getState().prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
    expect(getState().prefs.units).toBe(builtInPrefs().units === 'IP' ? 'SI' : 'IP');
  });
});
