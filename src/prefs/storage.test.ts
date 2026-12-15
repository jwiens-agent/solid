import { describe, expect, it, vi } from 'vitest';
import { defaultPrefs, type UserPrefs } from '../core/state';
import { initialStateFromPrefs, settingsFromPrefs } from './project';
import { serializePrefs } from './schema';
import {
  PREFS_KEY,
  loadPrefs,
  reportProblems,
  startPrefsSaver,
  type KeyValueStore,
} from './storage';

function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const store: KeyValueStore & { data: Map<string, string>; writes: string[] } = {
    data,
    writes: [],
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      store.writes.push(k);
      data.set(k, v);
    },
  };
  return store;
}

describe('loadPrefs', () => {
  it('uses the key solid.prefs.v1', () => {
    expect(PREFS_KEY).toBe('solid.prefs.v1');
  });

  it('nothing stored: defaults, no problem', () => {
    expect(loadPrefs(memoryStore())).toEqual({ prefs: defaultPrefs(), problems: [] });
  });

  it('reads stored prefs', () => {
    const prefs: UserPrefs = { ...defaultPrefs(), units: 'SI', snap: false };
    const r = loadPrefs(memoryStore({ [PREFS_KEY]: serializePrefs(prefs) }));
    expect(r.prefs).toEqual(prefs);
    expect(r.problems).toEqual([]);
  });

  it('AC5: loading a pre-T24 record writes nothing and never reads the keymap store', () => {
    const text = JSON.stringify({
      format: 'solid-prefs',
      version: 1,
      gestures: { orbit: ['Alt+Left'] },
    });
    const reads: string[] = [];
    const store = memoryStore({ [PREFS_KEY]: text });
    const spy: KeyValueStore = {
      getItem: (k) => (reads.push(k), store.getItem(k)),
      setItem: store.setItem,
    };
    const r = loadPrefs(spy);
    expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Left'], drawOnGround: [] });
    expect(r.problems).toHaveLength(1);
    expect(store.writes).toEqual([]);
    expect(store.data.get(PREFS_KEY)).toBe(text);
    expect(reads).toEqual([PREFS_KEY]); // AC7: solid.keymap.v1 is not read
  });

  it('bad JSON gives defaults and one problem', () => {
    const r = loadPrefs(memoryStore({ [PREFS_KEY]: '{{{' }));
    expect(r.prefs).toEqual(defaultPrefs());
    expect(r.problems).toHaveLength(1);
  });

  it('a getItem that throws gives defaults and one problem', () => {
    const r = loadPrefs({
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {},
    });
    expect(r.prefs).toEqual(defaultPrefs());
    expect(r.problems).toHaveLength(1);
  });

  it('no storage at all gives defaults and one problem', () => {
    const r = loadPrefs(null);
    expect(r.prefs).toEqual(defaultPrefs());
    expect(r.problems).toHaveLength(1);
  });

  it('never reads solid.keymap.v1', () => {
    const store = memoryStore({ 'solid.keymap.v1': '{"x":1}' });
    const get = vi.spyOn(store, 'getItem');
    loadPrefs(store);
    expect(get.mock.calls.map((c) => c[0])).toEqual([PREFS_KEY]);
  });
});

describe('reportProblems', () => {
  it('calls notify once for any number of problems, and not at all for none', () => {
    const notify = vi.fn();
    reportProblems([], notify);
    expect(notify).not.toHaveBeenCalled();
    reportProblems(['a', 'b', 'c'], notify);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]?.[0]).toContain('a');
    expect(notify.mock.calls[0]?.[0]).toContain('c');
  });

  it('survives a notify that throws', () => {
    expect(() =>
      reportProblems(['a'], () => {
        throw new Error('boom');
      }),
    ).not.toThrow();
  });
});

describe('startPrefsSaver', () => {
  function harness(storage: KeyValueStore | null) {
    let prefs = defaultPrefs();
    const listeners = new Set<() => void>();
    const notify = vi.fn();
    const stop = startPrefsSaver({
      getPrefs: () => prefs,
      subscribe: (l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
      storage,
      notify,
    });
    const change = (next: UserPrefs) => {
      prefs = next;
      for (const l of [...listeners]) l();
    };
    return { change, notify, stop, listeners };
  }

  it('writes only when the preferences change', () => {
    const store = memoryStore();
    const h = harness(store);
    expect(store.writes).toEqual([]); // not at startup
    h.change({ ...defaultPrefs() }); // same content
    expect(store.writes).toEqual([]);
    h.change({ ...defaultPrefs(), units: 'SI' });
    expect(store.writes).toEqual([PREFS_KEY]);
    expect(JSON.parse(store.data.get(PREFS_KEY) ?? '{}')).toMatchObject({ units: 'SI' });
  });

  it('writes only its own key', () => {
    const store = memoryStore({ 'solid.keymap.v1': 'KEEP' });
    const h = harness(store);
    h.change({ ...defaultPrefs(), snap: false });
    expect(store.data.get('solid.keymap.v1')).toBe('KEEP');
    expect([...store.data.keys()].sort()).toEqual(['solid.keymap.v1', PREFS_KEY].sort());
  });

  it('a setItem that throws is reported once and does not throw', () => {
    const store: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    const h = harness(store);
    expect(() => h.change({ ...defaultPrefs(), units: 'SI' })).not.toThrow();
    expect(() => h.change({ ...defaultPrefs(), units: 'SI', snap: false })).not.toThrow();
    expect(h.notify).toHaveBeenCalledTimes(1);
  });

  it('missing storage is reported once', () => {
    const h = harness(null);
    h.change({ ...defaultPrefs(), units: 'SI' });
    h.change({ ...defaultPrefs(), snap: false });
    expect(h.notify).toHaveBeenCalledTimes(1);
  });

  it('stops saving after unsubscribe', () => {
    const store = memoryStore();
    const h = harness(store);
    h.stop();
    h.change({ ...defaultPrefs(), units: 'SI' });
    expect(store.writes).toEqual([]);
  });
});

describe('initial state (T21 AC4)', () => {
  it('stored { SI, 0.5, snap off } becomes the project settings', () => {
    const stored: UserPrefs = {
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      projection: 'perspective',
      gestures: {},
    };
    const { prefs } = loadPrefs(memoryStore({ [PREFS_KEY]: serializePrefs(stored) }));
    const s = initialStateFromPrefs(prefs);
    expect(s.project.settings).toEqual({ units: 'SI', gridSize: 0.5, snap: false });
    expect(s.prefs).toEqual(stored);
  });

  it('nothing stored gives IP, 0.3048 m, snap on', () => {
    const s = initialStateFromPrefs(loadPrefs(memoryStore()).prefs);
    expect(s.project.settings).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
  });

  it('settingsFromPrefs copies only the three settings', () => {
    const prefs = { ...defaultPrefs(), gestures: { orbit: ['Alt+Right'] } };
    const s = settingsFromPrefs(prefs);
    expect(s).toEqual({ units: 'IP', gridSize: 0.3048, snap: true });
    expect(s).not.toHaveProperty('gestures');
  });

  it('does not share the gesture arrays with its input', () => {
    const prefs = { ...defaultPrefs(), gestures: { orbit: ['Alt+Right'] } };
    const s = initialStateFromPrefs(prefs);
    expect(s.prefs.gestures.orbit).not.toBe(prefs.gestures.orbit);
  });
});
