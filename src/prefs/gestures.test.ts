import { parseGestureChord } from '@solid/keymap';
import { describe, expect, it } from 'vitest';
import { defaultPrefs } from '../core/state';
import {
  GESTURES,
  buildGestureTable,
  checkGestureChords,
  gestureTable,
  isReserved,
  withGesture,
} from './gestures';

describe('gesture policy (§3.9, R4.4)', () => {
  it('has pan, orbit and zoom with the default chords', () => {
    expect([...GESTURES]).toEqual(['pan', 'orbit', 'zoom']);
    const t = gestureTable(defaultPrefs());
    expect(t.forGesture('pan').map((c) => c.button)).toEqual(['middle']);
    expect(t.gestureFor(parseGestureChord('Middle'))).toBe('pan');
    expect(t.gestureFor(parseGestureChord('Shift+Middle'))).toBe('orbit');
    expect(t.gestureFor(parseGestureChord('Ctrl+Middle'))).toBe('zoom');
  });

  it('reserves plain Left and plain Right only', () => {
    expect(isReserved(parseGestureChord('Left'))).toBe(true);
    expect(isReserved(parseGestureChord('Right'))).toBe(true);
    expect(isReserved(parseGestureChord('Middle'))).toBe(false);
    expect(isReserved(parseGestureChord('Alt+Right'))).toBe(false);
    expect(isReserved(parseGestureChord('Shift+Left'))).toBe(false);
  });

  it('memoizes on the prefs object', () => {
    const p = defaultPrefs();
    expect(gestureTable(p)).toBe(gestureTable(p));
    expect(gestureTable({ ...p })).not.toBe(gestureTable(p));
  });

  it('applies overrides from the prefs', () => {
    const p = { ...defaultPrefs(), gestures: { orbit: ['Alt+Right'] } };
    expect(gestureTable(p).gestureFor(parseGestureChord('Alt+Right'))).toBe('orbit');
    expect(gestureTable(p).gestureFor(parseGestureChord('Shift+Middle'))).toBeNull();
  });

  it('buildGestureTable gives an independent, mutable table', () => {
    const a = buildGestureTable();
    a.set('pan', [parseGestureChord('Alt+Left')]);
    expect(buildGestureTable().gestureFor(parseGestureChord('Middle'))).toBe('pan');
  });

  it('checkGestureChords refuses reserved chords and cites R4.4', () => {
    for (const c of ['Left', 'Right']) {
      const r = checkGestureChords('pan', [c]);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.message).toContain('R4.4');
    }
  });

  it('checkGestureChords refuses unknown gestures, bad chords and wrong types', () => {
    expect(checkGestureChords('spin', ['Alt+Right']).ok).toBe(false);
    expect(checkGestureChords('constructor', ['Alt+Right']).ok).toBe(false);
    expect(checkGestureChords('pan', ['Hyper+Left']).ok).toBe(false);
    expect(checkGestureChords('pan', 'Middle').ok).toBe(false);
    expect(checkGestureChords('pan', [3]).ok).toBe(false);
  });

  it('checkGestureChords returns canonical, de-duplicated text and a fresh array', () => {
    const input = ['alt+right', 'Alt+Right'];
    const r = checkGestureChords('orbit', input);
    expect(r).toEqual({ ok: true, chords: ['Alt+Right'] });
    expect(input).toEqual(['alt+right', 'Alt+Right']);
  });

  it('withGesture refuses a chord bound to another gesture', () => {
    const r = withGesture({}, 'orbit', ['Middle']); // pan's default
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain('pan');
  });

  it('withGesture accepts Middle once pan has moved off it', () => {
    const moved = withGesture({}, 'pan', ['Alt+Left']);
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const r = withGesture(moved.overrides, 'orbit', ['Middle']);
    expect(r).toEqual({ ok: true, overrides: { pan: ['Alt+Left'], orbit: ['Middle'] } });
  });

  it('withGesture does not change its input', () => {
    const current = { orbit: ['Alt+Right'] };
    withGesture(current, 'zoom', ['Ctrl+Alt+Middle']);
    expect(current).toEqual({ orbit: ['Alt+Right'] });
  });
});
