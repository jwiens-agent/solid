// Independent tester cases for T24 (AC1, AC5 storage round trip), written from the handoff.
import { describe, expect, it } from 'vitest';
import { defaultPrefs } from '../core/state';
import { builtInPrefs, parsePrefs, serializePrefs } from './schema';
import {
  checkGestureChords,
  cameraGestureFor,
  gestureTable,
  isDrawOnGroundPress,
  GESTURES,
  DRAW_ON_GROUND_MESSAGE,
} from './gestures';
import { parseGestureChord } from '@solid/keymap';

const chord = (t: string) => parseGestureChord(t);

describe('T24 drawOnGround gesture', () => {
  it('default is Alt+Left and is not a camera gesture', () => {
    const p = defaultPrefs();
    expect(GESTURES).toEqual(['pan', 'orbit', 'zoom', 'drawOnGround']);
    expect(isDrawOnGroundPress(p, chord('Alt+Left'))).toBe(true);
    expect(cameraGestureFor(p, chord('Alt+Left'))).toBeNull();
    expect(cameraGestureFor(p, chord('Middle'))).toBe('pan');
  });
  it.each(['Alt+Middle', 'Alt+Right', 'Left'])('refuses %s', (t) => {
    const r = checkGestureChords('drawOnGround', [t]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(DRAW_ON_GROUND_MESSAGE);
  });
  it('accepts Ctrl+Shift+Left', () => {
    const r = checkGestureChords('drawOnGround', ['Ctrl+Shift+Left']);
    expect(r.ok).toBe(true);
  });
  it('a rebinding persists through serialize/parse and moves the default', () => {
    const p = { ...builtInPrefs(), gestures: { drawOnGround: ['Ctrl+Shift+Left'] } };
    const r = parsePrefs(serializePrefs(p));
    expect(r.problems).toEqual([]);
    expect(isDrawOnGroundPress(r.prefs, chord('Ctrl+Shift+Left'))).toBe(true);
    expect(isDrawOnGroundPress(r.prefs, chord('Alt+Left'))).toBe(false);
    expect(gestureTable(r.prefs).gestureFor(chord('Alt+Left'))).toBeNull();
  });
});
