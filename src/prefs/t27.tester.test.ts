// Independent tester cases for T27 (AC1-AC5, AC7), written from the handoff.
import { describe, expect, it, vi } from 'vitest';
import { parsePrefs, serializePrefs } from './schema';
import { PREFS_KEY, loadPrefs, type KeyValueStore } from './storage';

const rec = (gestures: Record<string, string[]>) =>
  JSON.stringify({ format: 'solid-prefs', version: 1, gestures });
const msg = (g: string) =>
  `Preferences: "Alt+Left" is bound to ${g}, so "Draw box on the ground" has no chord now. Pick one in Preferences.`;

describe('T27 AC1 keep overrides', () => {
  it.each(['orbit', 'pan', 'zoom'])('%s on Alt+Left', (g) => {
    const r = parsePrefs(rec({ [g]: ['Alt+Left'] }));
    expect(r.prefs.gestures).toEqual({ [g]: ['Alt+Left'], drawOnGround: [] });
    expect(r.problems).toEqual([msg(g)]);
  });
  it('keeps other overrides too', () => {
    const r = parsePrefs(rec({ orbit: ['Alt+Left'], pan: ['Alt+Right'] }));
    expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Left'], pan: ['Alt+Right'], drawOnGround: [] });
    expect(r.problems).toHaveLength(1);
  });
});

describe('T27 AC2 T21 rule retained', () => {
  const fallback = (g: Record<string, string[]>) => {
    const r = parsePrefs(rec(g));
    expect(r.prefs.gestures).toEqual({});
    expect(r.problems).toHaveLength(1);
    expect(r.problems[0]).toContain('using the default gestures');
    expect(r.problems[0]).not.toContain('has no chord now');
  };
  it('two camera gestures one chord', () => fallback({ orbit: ['Alt+Right'], pan: ['Alt+Right'] }));
  it('stored drawOnGround conflict', () =>
    fallback({ drawOnGround: ['Shift+Left'], pan: ['Shift+Left'] }));
  it('camera conflict plus default hit', () =>
    fallback({ orbit: ['Alt+Left'], pan: ['Alt+Right'], zoom: ['Alt+Right'] }));
  it('stored drawOnGround on Alt+Left with camera on Alt+Left', () =>
    fallback({ drawOnGround: ['Alt+Left'], orbit: ['Alt+Left'] }));
});

describe('T27 AC3 no regression', () => {
  it('no conflict', () => {
    const r = parsePrefs(rec({ orbit: ['Alt+Right'] }));
    expect(r.problems).toEqual([]);
    expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Right'] });
  });
  it('explicit empty drawOnGround', () => {
    const r = parsePrefs(rec({ orbit: ['Alt+Left'], drawOnGround: [] }));
    expect(r.problems).toEqual([]);
    expect(r.prefs.gestures).toEqual({ orbit: ['Alt+Left'], drawOnGround: [] });
  });
  it('empty record has no problem', () => {
    expect(parsePrefs(rec({})).problems).toEqual([]);
  });
});

describe('T27 AC4 round trip', () => {
  it('serializes drawOnGround [] and reparses silently', () => {
    const first = parsePrefs(rec({ orbit: ['Alt+Left'] }));
    const text = serializePrefs(first.prefs);
    expect(JSON.parse(text).gestures.drawOnGround).toEqual([]);
    const again = parsePrefs(text);
    expect(again.problems).toEqual([]);
    expect(again.prefs).toEqual(first.prefs);
  });
});

describe('T27 AC5/AC7 load is read-only', () => {
  it('no setItem; only solid.prefs.v1 read', () => {
    const getItem = vi.fn((k: string) => (k === PREFS_KEY ? rec({ orbit: ['Alt+Left'] }) : null));
    const setItem = vi.fn();
    const store: KeyValueStore = { getItem, setItem };
    const r = loadPrefs(store);
    expect(r.problems).toEqual([msg('orbit')]);
    expect(setItem).not.toHaveBeenCalled();
    expect(getItem.mock.calls.map((c) => c[0])).toEqual([PREFS_KEY]);
  });
});
