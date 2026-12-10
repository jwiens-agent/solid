import { parseGestureChord } from '@solid/keymap';
import { describe, expect, it } from 'vitest';
import { defaultPrefs } from '../core/state';
import {
  DEFAULT_GESTURES,
  DRAW_ON_GROUND_MESSAGE,
  GESTURES,
  cameraGestureFor,
  isDrawOnGroundPress,
  buildGestureTable,
  checkGestureChords,
  gestureTable,
  isReserved,
  withGesture,
} from './gestures';

describe('gesture policy (§3.9, R4.4)', () => {
  it('has pan, orbit, zoom and drawOnGround with the default chords', () => {
    expect([...GESTURES]).toEqual(['pan', 'orbit', 'zoom', 'drawOnGround']);
    expect(gestureTable(defaultPrefs()).gestureFor(parseGestureChord('Alt+Left'))).toBe(
      'drawOnGround',
    );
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
    a.set('pan', [parseGestureChord('Alt+Shift+Left')]);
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
    const moved = withGesture({}, 'pan', ['Alt+Shift+Left']);
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const r = withGesture(moved.overrides, 'orbit', ['Middle']);
    expect(r).toEqual({ ok: true, overrides: { pan: ['Alt+Shift+Left'], orbit: ['Middle'] } });
  });

  it('withGesture does not change its input', () => {
    const current = { orbit: ['Alt+Right'] };
    withGesture(current, 'zoom', ['Ctrl+Alt+Middle']);
    expect(current).toEqual({ orbit: ['Alt+Right'] });
  });
});

describe('drawOnGround (D39, T24 AC1)', () => {
  it('defaults to Alt+Left', () => {
    expect([...DEFAULT_GESTURES.drawOnGround]).toEqual(['Alt+Left']);
  });

  it.each(['Alt+Middle', 'Alt+Right', 'Left', 'Middle'])('refuses %s with the message', (c) => {
    expect(checkGestureChords('drawOnGround', [c])).toEqual({
      ok: false,
      message: DRAW_ON_GROUND_MESSAGE,
    });
    expect(DRAW_ON_GROUND_MESSAGE).toBe(
      'Draw box on the ground needs the left button and a modifier.',
    );
  });

  it('accepts Ctrl+Shift+Left and an empty list', () => {
    expect(checkGestureChords('drawOnGround', ['Ctrl+Shift+Left'])).toEqual({
      ok: true,
      chords: ['Ctrl+Shift+Left'],
    });
    expect(checkGestureChords('drawOnGround', [])).toEqual({ ok: true, chords: [] });
  });

  it('shows a conflict when Alt+Left is also bound to pan', () => {
    const r = withGesture({}, 'pan', ['Alt+Left']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/Alt\+Left.*pan.*drawOnGround|Alt\+Left.*drawOnGround/);
  });

  it('cameraGestureFor never returns drawOnGround', () => {
    const p = defaultPrefs();
    expect(cameraGestureFor(p, parseGestureChord('Alt+Left'))).toBeNull();
    expect(isDrawOnGroundPress(p, parseGestureChord('Alt+Left'))).toBe(true);
    expect(cameraGestureFor(p, parseGestureChord('Middle'))).toBe('pan');
    expect(cameraGestureFor(p, parseGestureChord('Shift+Middle'))).toBe('orbit');
    expect(cameraGestureFor(p, parseGestureChord('Ctrl+Middle'))).toBe('zoom');
    const q = { ...p, gestures: { drawOnGround: ['Ctrl+Shift+Left'] } };
    expect(cameraGestureFor(q, parseGestureChord('Ctrl+Shift+Left'))).toBeNull();
    expect(isDrawOnGroundPress(q, parseGestureChord('Ctrl+Shift+Left'))).toBe(true);
    expect(isDrawOnGroundPress(q, parseGestureChord('Alt+Left'))).toBe(false);
  });
});
