// T33 round 1 (tester): mixed prefs.apply is one publication and one write.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installUiPort, createNullUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore, subscribe } from '../../core/store';
import { startPrefsSaver } from '../../prefs/storage';
import './commands';
import '../units/commands';

let writes: string[] = [];
let pubs = 0;
let stops: (() => void)[] = [];
afterEach(() => {
  stops.forEach((s) => s());
  stops = [];
});
beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  installUiPort({ ...createNullUiPort(), notify: () => {} });
  writes = [];
  pubs = 0;
  stops.push(
    startPrefsSaver({
      getPrefs: () => getState().prefs,
      subscribe,
      storage: { getItem: () => null, setItem: (_k: string, v: string) => void writes.push(v) },
      notify: () => {},
    }),
    subscribe(() => void pubs++),
  );
});

describe('T33 round 1 tester: prefs.apply write count', () => {
  it.each([
    ['units+projection', { units: 'SI', projection: 'orthographic' }],
    [
      'units+gridSize+snap+projection',
      { units: 'SI', gridSize: 0.5, snap: false, projection: 'orthographic' },
    ],
    [
      'units+projection+gestures',
      { units: 'SI', projection: 'orthographic', gestures: { orbit: ['Alt+Right'] } },
    ],
  ])('%s', (_n, args) => {
    expect(registry.run('prefs.apply', args).ran).toBe(true);
    expect(pubs).toBe(1);
    expect(writes).toHaveLength(1);
    const rec = JSON.parse(writes[0]!);
    expect(rec.projection).toBe('orthographic');
    expect(rec.units).toBe('SI');
    expect(getState().project.settings).not.toHaveProperty('projection');
    expect(getState().prefs.projection).toBe('orthographic');
  });
  it('projection alone: one publication, one write', () => {
    registry.run('prefs.apply', { projection: 'orthographic' });
    expect([pubs, writes.length]).toEqual([1, 1]);
  });
  it('perspective back with units: one write, final values stored', () => {
    registry.run('prefs.apply', { projection: 'orthographic' });
    registry.run('prefs.apply', { units: 'SI', projection: 'perspective' });
    expect(writes).toHaveLength(2);
    expect(JSON.parse(writes[1]!)).toMatchObject({ units: 'SI', projection: 'perspective' });
  });
});
