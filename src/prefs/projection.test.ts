// T33 (P2-§6 AC1, D62): the projection preference, and Phase 1 records loading unchanged.
import { describe, expect, it } from 'vitest';
import { defaultPrefs } from '../core/state';
import phase1Text from './fixtures/phase1-prefs.json?raw';
import { PREFS_KEY, loadPrefs, type KeyValueStore } from './storage';
import { migratePrefs, parsePrefs, serializePrefs } from './schema';

function spyStore(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  const writes: string[] = [];
  const store: KeyValueStore = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      writes.push(k);
      data.set(k, v);
    },
  };
  return { store, writes, data };
}

describe('Phase 1 prefs fixture (written by release/v1 serializePrefs)', () => {
  it('is a v1 record with no projection key', () => {
    const raw = JSON.parse(phase1Text) as Record<string, unknown>;
    expect(raw.format).toBe('solid-prefs');
    expect(raw.version).toBe(1);
    expect(Object.keys(raw)).toEqual([
      'format',
      'version',
      'units',
      'gridSize',
      'snap',
      'gestures',
    ]);
  });

  it('parses to the Phase 1 values plus projection perspective, with no problem', () => {
    const r = parsePrefs(phase1Text);
    expect(r.problems).toEqual([]);
    expect(r.prefs).toEqual({
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      projection: 'perspective',
      gestures: { orbit: ['Alt+Right'] },
    });
  });

  it('loading writes nothing', () => {
    const { store, writes, data } = spyStore({ [PREFS_KEY]: phase1Text });
    const r = loadPrefs(store);
    expect(r.prefs.projection).toBe('perspective');
    expect(writes).toEqual([]);
    expect(data.get(PREFS_KEY)).toBe(phase1Text);
  });
});

describe('projection key (D62)', () => {
  it('defaults to perspective', () => {
    expect(defaultPrefs().projection).toBe('perspective');
  });

  it('serializes the key, and parse(serialize(p)) round-trips both values', () => {
    for (const projection of ['perspective', 'orthographic'] as const) {
      const p = { ...defaultPrefs(), projection };
      const text = serializePrefs(p);
      expect(JSON.parse(text).projection).toBe(projection);
      expect(JSON.parse(text).version).toBe(1);
      const r = parsePrefs(text);
      expect(r.problems).toEqual([]);
      expect(r.prefs).toEqual(p);
    }
  });

  it('an invalid value gives perspective and exactly one problem', () => {
    for (const bad of ['sideways', 3, null, true, {}]) {
      const text = JSON.stringify({ ...JSON.parse(phase1Text), projection: bad });
      const r = parsePrefs(text);
      expect(r.prefs.projection).toBe('perspective');
      expect(r.problems).toHaveLength(1);
      expect(r.problems[0]).toContain('projection');
      // Everything else still loads.
      expect(r.prefs.units).toBe('SI');
      expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
    }
  });

  it('a wrong version still gives all defaults (the key does not change the version)', () => {
    const r = parsePrefs(JSON.stringify({ ...JSON.parse(phase1Text), version: 2 }));
    expect(r.prefs).toEqual(defaultPrefs());
    expect(r.problems).toHaveLength(1);
  });

  it('migratePrefs fills a missing key, keeps a present one, and copies', () => {
    const old = { format: 'solid-prefs', version: 1, units: 'IP' };
    const migrated = migratePrefs(old);
    expect(migrated).toEqual({ ...old, projection: 'perspective' });
    expect(old).not.toHaveProperty('projection');
    expect(migratePrefs({ ...old, projection: 'orthographic' }).projection).toBe('orthographic');
    expect(migratePrefs({ ...old, projection: 'junk' }).projection).toBe('junk');
  });

  it('a stored orthographic record loads as orthographic without writing', () => {
    const text = serializePrefs({ ...defaultPrefs(), projection: 'orthographic' });
    const { store, writes } = spyStore({ [PREFS_KEY]: text });
    expect(loadPrefs(store).prefs.projection).toBe('orthographic');
    expect(writes).toEqual([]);
  });
});
