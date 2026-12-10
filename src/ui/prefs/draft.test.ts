import { describe, expect, it } from 'vitest';
import { createInitialState } from '../../core/state';
import { DRAW_ON_GROUND_MESSAGE, type GestureId } from '../../prefs/gestures';
import {
  addChord,
  applyArgs,
  canSave,
  chordFromPress,
  conflictedGestures,
  conflicts,
  draftFromState,
  gridError,
  removeChord,
  withGridText,
  withUnits,
} from './draft';

const press = (
  button: number,
  mods: Partial<Record<'ctrl' | 'alt' | 'shift' | 'meta', boolean>> = {},
  gesture: GestureId = 'pan',
) =>
  chordFromPress(
    {
      button,
      ctrlKey: !!mods.ctrl,
      altKey: !!mods.alt,
      shiftKey: !!mods.shift,
      metaKey: !!mods.meta,
    },
    gesture,
  );

describe('draft', () => {
  const fresh = () => draftFromState(createInitialState());

  it('starts from the project settings and the effective gestures', () => {
    const d = fresh();
    expect(d.units).toBe('IP');
    expect(d.snap).toBe(true);
    expect(d.gridMetres).toBeCloseTo(0.3048, 9);
    expect(d.gridText).toBe("1'");
    expect(d.gestures).toEqual({
      pan: ['Middle'],
      orbit: ['Shift+Middle'],
      zoom: ['Ctrl+Middle'],
      drawOnGround: ['Alt+Left'],
    });
    expect(canSave(d)).toBe(true);
  });

  it('parses the grid text in the draft units', () => {
    const d = withUnits(fresh(), 'SI');
    expect(d.gridText).toBe('0.305 m');
    expect(d.gridMetres).toBeCloseTo(0.3048, 9); // the size is kept exactly, only the text changes
    expect(withGridText(d, '0.5').gridMetres).toBe(0.5);
    expect(withGridText(fresh(), "2'").gridMetres).toBeCloseTo(0.6096, 9);
  });

  it('refuses a grid size that is not a length above 0', () => {
    for (const text of ['', 'abc', '0', '-1', '0 m']) {
      const d = withGridText(withUnits(fresh(), 'SI'), text);
      expect(d.gridMetres, text).toBeNull();
      expect(gridError(d)).toMatch(/above 0/);
      expect(canSave(d)).toBe(false);
    }
  });

  it('refuses a plain left or right press and a side button; accepts modified and middle', () => {
    for (const r of [press(0), press(2)]) {
      expect(r.ok).toBe(false);
      expect(r).toMatchObject({
        message: expect.stringMatching(/^Plain left and right clicks are reserved for selecting/),
      });
    }
    expect(press(3)).toMatchObject({
      ok: false,
      message: expect.stringContaining('cannot be used'),
    });
    expect(press(4).ok).toBe(false);
    expect(press(1).ok).toBe(true);
    expect(press(2, { alt: true })).toMatchObject({
      ok: true,
      chord: { button: 'right', alt: true },
    });
    expect(press(0, { ctrl: true }).ok).toBe(true);
  });

  it('adds and removes chips, without duplicates', () => {
    let d = fresh();
    const r = press(2, { alt: true });
    if (!r.ok) throw new Error('unexpected');
    d = addChord(addChord(d, 'orbit', r.chord), 'orbit', r.chord);
    expect(d.gestures.orbit).toEqual(['Shift+Middle', 'Alt+Right']);
    d = removeChord(d, 'orbit', 'Shift+Middle');
    expect(d.gestures.orbit).toEqual(['Alt+Right']);
  });

  it('a chord on two gestures is a conflict that disables Save until one chip is removed', () => {
    const r = press(1, { shift: true });
    if (!r.ok) throw new Error('unexpected');
    let d = addChord(fresh(), 'pan', r.chord);
    expect([...conflictedGestures(d)].sort()).toEqual(['orbit', 'pan']);
    expect(canSave(d)).toBe(false);
    d = removeChord(d, 'orbit', 'Shift+Middle');
    expect(conflictedGestures(d).size).toBe(0);
    expect(canSave(d)).toBe(true);
  });

  it('Draw box on the ground refuses anything but left plus a modifier, with the exact message', () => {
    for (const r of [
      press(1, { alt: true }, 'drawOnGround'),
      press(2, { alt: true }, 'drawOnGround'),
      press(0, {}, 'drawOnGround'),
    ]) {
      expect(r).toEqual({ ok: false, message: DRAW_ON_GROUND_MESSAGE });
    }
    expect(press(0, { ctrl: true, shift: true }, 'drawOnGround')).toMatchObject({
      ok: true,
      chord: { button: 'left', ctrl: true, shift: true },
    });
  });

  it('Alt+Left on Pan conflicts with Draw box on the ground and disables Save until removed', () => {
    const r = press(0, { alt: true });
    if (!r.ok) throw new Error('unexpected');
    let d = addChord(fresh(), 'pan', r.chord);
    expect(conflicts(d).get('Alt+Left')?.slice().sort()).toEqual(['drawOnGround', 'pan']);
    expect([...conflictedGestures(d)].sort()).toEqual(['drawOnGround', 'pan']);
    expect(canSave(d)).toBe(false);
    d = removeChord(d, 'pan', 'Alt+Left');
    expect(canSave(d)).toBe(true);
  });

  it('builds the prefs.apply arguments', () => {
    const d = withGridText(withUnits(fresh(), 'SI'), '0.5');
    expect(applyArgs({ ...d, snap: false })).toEqual({
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      gestures: {
        pan: ['Middle'],
        orbit: ['Shift+Middle'],
        zoom: ['Ctrl+Middle'],
        drawOnGround: ['Alt+Left'],
      },
    });
  });
});
