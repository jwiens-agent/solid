import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installUiPort, createNullUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import './commands';
import '../grid/commands';
import '../units/commands';

const run = (id: string, args?: unknown) => registry.run(id, args);
const openDialog = vi.fn();
const focusField = vi.fn();

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  openDialog.mockClear();
  focusField.mockClear();
  installUiPort({ ...createNullUiPort(), openDialog, focusField });
});

describe('units, grid and snap commands (T21 AC2, D24)', () => {
  it('units.toggle flips project and prefs together, with no undo step', () => {
    expect(run('units.toggle')).toEqual({ ran: true });
    expect(getState().project.settings.units).toBe('SI');
    expect(getState().prefs.units).toBe('SI');
    expect(history.canUndo()).toBe(false);
    run('units.toggle');
    expect(getState().project.settings.units).toBe('IP');
    expect(getState().prefs.units).toBe('IP');
  });

  it('units.setSI and units.setIP set the units on both', () => {
    run('units.setSI');
    run('units.setSI');
    expect(getState().project.settings.units).toBe('SI');
    expect(getState().prefs.units).toBe('SI');
    run('units.setIP');
    expect(getState().project.settings.units).toBe('IP');
    expect(getState().prefs.units).toBe('IP');
    expect(history.canUndo()).toBe(false);
  });

  it('grid.setSize { size: 0.5 } sets both, with no undo step', () => {
    expect(run('grid.setSize', { size: 0.5 }).ran).toBe(true);
    expect(getState().project.settings.gridSize).toBe(0.5);
    expect(getState().prefs.gridSize).toBe(0.5);
    expect(history.canUndo()).toBe(false);
  });

  it.each([[0], [-1], [NaN], [Infinity], ['0.5'], [null], [undefined]])(
    'grid.setSize refuses size %s with bad-args and changes nothing',
    (size) => {
      const before = getState();
      const r = run('grid.setSize', { size });
      expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
      expect(r.message).toBeTruthy();
      expect(getState()).toBe(before);
    },
  );

  it('grid.setSize refuses arguments that are not an object, and an inherited size', () => {
    expect(run('grid.setSize', 0.5)).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(run('grid.setSize', [])).toMatchObject({ ran: false, reason: 'bad-args' });
    const inherited = Object.create({ size: 0.5 }) as object;
    expect(run('grid.setSize', inherited)).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(getState().project.settings.gridSize).toBe(0.3048);
  });

  it('grid.setSize does not freeze or keep the caller object', () => {
    const args = { size: 0.5 };
    run('grid.setSize', args);
    expect(Object.isFrozen(args)).toBe(false);
  });

  it('grid.setSize without arguments opens Preferences on the grid field', () => {
    expect(run('grid.setSize').ran).toBe(true);
    expect(openDialog).toHaveBeenCalledWith('prefs');
    expect(focusField).toHaveBeenCalledWith('gridSize');
    expect(getState().project.settings.gridSize).toBe(0.3048);
  });

  it('grid.toggleSnap flips snap on both, with no undo step', () => {
    run('grid.toggleSnap');
    expect(getState().project.settings.snap).toBe(false);
    expect(getState().prefs.snap).toBe(false);
    run('grid.toggleSnap');
    expect(getState().project.settings.snap).toBe(true);
    expect(history.canUndo()).toBe(false);
  });

  it('an opened project with its own settings: a change writes prefs from the project value', () => {
    initStore({
      ...createInitialState(),
      project: {
        ...createInitialState().project,
        settings: { units: 'SI', gridSize: 1, snap: false },
      },
    });
    run('grid.toggleSnap');
    expect(getState().project.settings).toEqual({ units: 'SI', gridSize: 1, snap: true });
    expect(getState().prefs).toMatchObject({ units: 'IP', gridSize: 0.3048, snap: true });
  });

  it('registers the keys and toolbar entries', () => {
    expect(registry.get('units.toggle')?.defaultKeys).toEqual(['u t']);
    expect(registry.get('grid.toggleSnap')?.defaultKeys).toEqual(['g s']);
    expect(registry.get('prefs.open')?.defaultKeys).toEqual(['o p']);
    for (const id of ['units.toggle', 'units.setIP', 'units.setSI']) {
      expect(registry.get(id)?.toolbar).toBeDefined();
    }
  });

  it('prefs.open opens the prefs dialog', () => {
    run('prefs.open');
    expect(openDialog).toHaveBeenCalledWith('prefs');
  });
});

describe('prefs.setGestures and prefs.resetGestures (T21 AC3)', () => {
  const set = (gesture: unknown, chords: unknown) => run('prefs.setGestures', { gesture, chords });

  it('refuses plain Left and plain Right, citing R4.4', () => {
    for (const c of ['Left', 'Right']) {
      const r = set('orbit', [c]);
      expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
      expect(r.message).toContain('R4.4');
    }
    expect(getState().prefs.gestures).toEqual({});
  });

  it('drawOnGround takes the left button with a modifier only (T24)', () => {
    for (const c of ['Alt+Middle', 'Alt+Right', 'Left']) {
      const r = set('drawOnGround', [c]);
      expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
      expect(r.message).toContain('Draw box on the ground needs the left button and a modifier.');
    }
    expect(set('drawOnGround', ['Ctrl+Shift+Left']).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({ drawOnGround: ['Ctrl+Shift+Left'] });
    expect(registry.get('prefs.setGestures')?.description).toContain('drawOnGround');
  });

  it('refuses a chord already bound to another gesture, and names it', () => {
    const r = set('orbit', ['Middle']);
    expect(r).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(r.message).toContain('pan');
    expect(getState().prefs.gestures).toEqual({});
  });

  it('refuses an unknown gesture, an invalid chord and wrong argument types', () => {
    expect(set('spin', ['Alt+Right'])).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(set('pan', ['Hyper+Left'])).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(set('pan', 'Alt+Right')).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(run('prefs.setGestures', 3)).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(run('prefs.setGestures', { gesture: 'pan' })).toMatchObject({
      ran: false,
      reason: 'bad-args',
    });
    expect(getState().prefs.gestures).toEqual({});
  });

  it('accepts Alt+Right and Ctrl+Shift+Left', () => {
    expect(set('orbit', ['Alt+Right']).ran).toBe(true);
    expect(set('zoom', ['Ctrl+Shift+Left']).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({
      orbit: ['Alt+Right'],
      zoom: ['Ctrl+Shift+Left'],
    });
  });

  it('accepts Middle for another gesture after pan is moved off it', () => {
    expect(set('orbit', ['Middle']).ran).toBe(false);
    expect(set('pan', ['Alt+Shift+Left']).ran).toBe(true);
    expect(set('orbit', ['Middle']).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({ pan: ['Alt+Shift+Left'], orbit: ['Middle'] });
  });

  it('allows an unbound gesture (empty list)', () => {
    expect(set('orbit', []).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({ orbit: [] });
  });

  it('does not touch project.settings or the undo history, and does not keep the caller array', () => {
    const before = getState().project;
    const chords = ['Alt+Right'];
    set('orbit', chords);
    expect(getState().project).toBe(before);
    expect(history.canUndo()).toBe(false);
    expect(Object.isFrozen(chords)).toBe(false);
    expect(getState().prefs.gestures.orbit).not.toBe(chords);
  });

  it('prefs.resetGestures restores all defaults', () => {
    set('orbit', ['Alt+Right']);
    set('zoom', ['Ctrl+Shift+Left']);
    const before = getState().project;
    expect(run('prefs.resetGestures').ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({});
    expect(getState().project).toBe(before);
  });

  it('prefs.resetGestures { gesture } restores one gesture only', () => {
    set('orbit', ['Alt+Right']);
    set('zoom', ['Ctrl+Shift+Left']);
    expect(run('prefs.resetGestures', { gesture: 'orbit' }).ran).toBe(true);
    expect(getState().prefs.gestures).toEqual({ zoom: ['Ctrl+Shift+Left'] });
    expect(run('prefs.resetGestures', { gesture: 'spin' })).toMatchObject({
      ran: false,
      reason: 'bad-args',
    });
  });
});

describe('prefs.apply', () => {
  it('writes units, grid, snap and gestures', () => {
    const r = run('prefs.apply', {
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      gestures: { orbit: ['Alt+Right'] },
    });
    expect(r.ran).toBe(true);
    expect(getState().project.settings).toEqual({ units: 'SI', gridSize: 0.5, snap: false });
    expect(getState().prefs).toEqual({
      units: 'SI',
      gridSize: 0.5,
      snap: false,
      projection: 'perspective',
      gestures: { orbit: ['Alt+Right'] },
    });
    expect(history.canUndo()).toBe(false);
  });

  it('changes only the fields given', () => {
    run('prefs.apply', { snap: false });
    expect(getState().prefs).toMatchObject({ units: 'IP', gridSize: 0.3048, snap: false });
  });

  it.each([
    ['units', { units: 'furlongs' }],
    ['grid size 0', { gridSize: 0 }],
    ['grid size NaN', { gridSize: NaN }],
    ['snap', { snap: 'yes' }],
    ['reserved chord', { gestures: { pan: ['Left'] } }],
    ['conflict', { gestures: { orbit: ['Middle'] } }],
    ['unknown gesture', { gestures: { spin: ['Alt+Right'] } }],
    ['unknown field', { colour: 'red' }],
    ['not an object', 'x'],
  ])('refuses %s with bad-args and changes nothing at all', (_n, args) => {
    const before = getState();
    expect(run('prefs.apply', args)).toMatchObject({ ran: false, reason: 'bad-args' });
    expect(getState()).toBe(before);
  });

  it('one invalid field blocks the valid ones too (validate before writing)', () => {
    const before = getState();
    const r = run('prefs.apply', { units: 'SI', gridSize: -1 });
    expect(r.ran).toBe(false);
    expect(getState()).toBe(before);
  });

  it('does not keep or freeze the caller objects', () => {
    const gestures = { orbit: ['Alt+Right'] };
    run('prefs.apply', { gestures });
    expect(Object.isFrozen(gestures)).toBe(false);
    expect(Object.isFrozen(gestures.orbit)).toBe(false);
  });

  it('an own property called __proto__ in gestures is refused, not applied', () => {
    const args = JSON.parse('{"gestures":{"__proto__":["Alt+Right"]}}') as unknown;
    expect(run('prefs.apply', args)).toMatchObject({ ran: false, reason: 'bad-args' });
  });
});
