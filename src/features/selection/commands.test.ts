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

  it('clear empties the selection and is bound to Escape', () => {
    run('selection.selectAll');
    expect(run('selection.clear')).toEqual({ ran: true });
    expect(sel()).toEqual([]);
    expect(run('selection.clear').ran).toBe(true);
    expect(registry.get('selection.clear')?.defaultKeys).toEqual(['Escape']);
    expect(registry.get('selection.selectAll')?.defaultKeys).toEqual(['Ctrl+A']);
  });
});
