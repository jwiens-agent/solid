import { beforeEach, describe, expect, it } from 'vitest';
import { bindPickHost } from '../../canvas/picking';
import { createContext } from '../../core/context';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { addRoom } from '../../model/ops';

registerAll();

const room = (id: string, x: number) => ({
  id,
  name: id,
  x,
  y: 0,
  width: 4,
  depth: 3,
  base: 0,
  height: 3,
});

beforeEach(() => {
  bindPickHost(null);
  initStore(createInitialState());
  createContext().transact('t', (m) => addRoom(addRoom(m, room('A', 0)), room('B', 10)));
});

const run = (id: string, args?: unknown) => registry.run(id, args, 'test');
const sel = () => getState().selection;

describe('selection.selectSurface', () => {
  it('selects, replaces, and toggles', () => {
    expect(run('selection.selectSurface', { roomId: 'A', face: 'north', toggle: false })).toEqual({
      ran: true,
    });
    expect(sel()).toEqual([{ kind: 'surface', roomId: 'A', face: 'north' }]);
    run('selection.selectSurface', { roomId: 'B', face: 'top' });
    expect(sel()).toEqual([{ kind: 'surface', roomId: 'B', face: 'top' }]);
    run('selection.selectSurface', { roomId: 'A', face: 'east', toggle: true });
    expect(sel()).toHaveLength(2);
    run('selection.selectSurface', { roomId: 'A', face: 'east', toggle: true });
    expect(sel()).toEqual([{ kind: 'surface', roomId: 'B', face: 'top' }]);
  });

  it('rejects bad arguments and unknown rooms, changing nothing', () => {
    expect(run('selection.selectSurface', { roomId: 'A', face: 'nope' }).reason).toBe('bad-args');
    expect(run('selection.selectSurface', { roomId: 3, face: 'top' }).reason).toBe('bad-args');
    expect(run('selection.selectSurface', { roomId: 'A', face: 'top', toggle: 'y' }).reason).toBe(
      'bad-args',
    );
    expect(run('selection.selectSurface', 5).reason).toBe('bad-args');
    expect(run('selection.selectSurface', { roomId: 'Z', face: 'top' }).reason).toBe('disabled');
    expect(sel()).toEqual([]);
  });

  it('without arguments uses the surface under the cursor, or is not available', () => {
    expect(run('selection.selectSurface').reason).toBe('disabled');
    expect(sel()).toEqual([]);
  });

  it('is not an undo step', () => {
    run('selection.selectSurface', { roomId: 'A', face: 'north' });
    run('edit.undo'); // undoes the two addRoom calls (one step), not the selection
    expect(getState().project.model.rooms).toHaveLength(0);
  });
});

describe('selection.selectRoom (s r)', () => {
  it('selects the whole rooms of the selected surfaces, once each', () => {
    run('selection.selectSurface', { roomId: 'B', face: 'north' });
    run('selection.selectSurface', { roomId: 'B', face: 'top', toggle: true });
    run('selection.selectSurface', { roomId: 'A', face: 'top', toggle: true });
    expect(run('selection.selectRoom')).toEqual({ ran: true });
    expect(sel()).toEqual([
      { kind: 'room', roomId: 'A' },
      { kind: 'room', roomId: 'B' },
    ]);
  });

  it('with nothing selected reports not available and changes nothing', () => {
    const before = getState();
    expect(run('selection.selectRoom')).toEqual({ ran: false, reason: 'disabled' });
    expect(getState()).toBe(before);
  });

  it('is bound to "s r"', () => {
    expect(registry.get('selection.selectRoom')?.defaultKeys).toEqual(['s r']);
  });
});

describe('selection.selectAll and selection.clear', () => {
  it('selectAll selects every room; not available on an empty model', () => {
    run('selection.selectAll');
    expect(sel()).toEqual([
      { kind: 'room', roomId: 'A' },
      { kind: 'room', roomId: 'B' },
    ]);
    initStore(createInitialState());
    expect(run('selection.selectAll').reason).toBe('disabled');
  });

  it('clear empties the selection and has no default key (Esc steps up, D53)', () => {
    run('selection.selectAll');
    expect(run('selection.clear')).toEqual({ ran: true });
    expect(sel()).toEqual([]);
    expect(run('selection.clear').ran).toBe(true);
    expect(registry.get('selection.clear')?.defaultKeys).toBeUndefined();
    expect(registry.get('selection.selectAll')?.defaultKeys).toEqual(['Ctrl+A']);
  });
});

describe('selection.pick (T30, D52)', () => {
  it('runs the click rule: room first, then surface; shift adds and removes', () => {
    expect(run('selection.pick', { roomId: 'A', face: 'north', shift: false })).toEqual({
      ran: true,
    });
    expect(sel()).toEqual([{ kind: 'room', roomId: 'A' }]);
    run('selection.pick', { roomId: 'A', face: 'east' });
    expect(sel()).toEqual([{ kind: 'surface', roomId: 'A', face: 'east' }]);
    run('selection.pick', { roomId: 'B', face: 'top', shift: true });
    expect(sel()).toEqual([
      { kind: 'surface', roomId: 'A', face: 'east' },
      { kind: 'room', roomId: 'B' },
    ]);
    run('selection.pick', { roomId: 'B', face: 'top', shift: true });
    expect(sel()).toEqual([{ kind: 'surface', roomId: 'A', face: 'east' }]);
  });
  it('rejects bad arguments, needs a known room, and adds no undo step', () => {
    expect(run('selection.pick', { roomId: 'A', face: 'nope' }).reason).toBe('bad-args');
    expect(run('selection.pick', { roomId: 'A', face: 'top', shift: 'y' }).reason).toBe('bad-args');
    expect(run('selection.pick', { roomId: 'Z', face: 'top' }).reason).toBe('disabled');
    expect(run('selection.pick').reason).toBe('disabled');
    const before = getState().project.model;
    run('selection.pick', { roomId: 'A', face: 'top' });
    expect(getState().project.model).toBe(before);
  });
  it('has no default key', () => {
    expect(registry.get('selection.pick')?.defaultKeys).toBeUndefined();
  });
});

describe('selection.stepUp (T30, D53)', () => {
  it('steps surfaces up to rooms, then clears, then does nothing; no undo step', () => {
    const before = getState().project.model;
    run('selection.selectSurface', { roomId: 'A', face: 'north' });
    run('selection.selectSurface', { roomId: 'B', face: 'top', toggle: true });
    expect(run('selection.stepUp')).toEqual({ ran: true });
    expect(sel()).toEqual([
      { kind: 'room', roomId: 'A' },
      { kind: 'room', roomId: 'B' },
    ]);
    run('selection.stepUp');
    expect(sel()).toEqual([]);
    expect(run('selection.stepUp').ran).toBe(true);
    expect(sel()).toEqual([]);
    expect(getState().project.model).toBe(before);
    expect(run('edit.undo').ran).toBe(true); // undoes the setup's addRoom, not a selection
    expect(getState().project.model.rooms).toHaveLength(0);
  });
  it('rooms and surfaces together step up to the rooms', () => {
    run('selection.selectAll');
    run('selection.pick', { roomId: 'A', face: 'top' }); // A: room level -> that surface
    expect(sel()).toEqual([{ kind: 'surface', roomId: 'A', face: 'top' }]);
    run('selection.pick', { roomId: 'B', face: 'top', shift: true }); // B added as a room
    run('selection.stepUp');
    expect(sel()).toEqual([
      { kind: 'room', roomId: 'A' },
      { kind: 'room', roomId: 'B' },
    ]);
  });
  it('Escape is its default key and selection.clear is still registered without one', () => {
    expect(registry.get('selection.stepUp')?.defaultKeys).toEqual(['Escape']);
    expect(registry.get('selection.clear')).toBeDefined();
    expect(registry.get('selection.clear')?.defaultKeys).toBeUndefined();
  });
});
