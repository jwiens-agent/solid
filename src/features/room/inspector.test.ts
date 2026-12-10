// Inspector commands (PLAN T14): property and type commands, arguments, bad arguments, undo, and
// the no-argument forms that focus a field (AC 5).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createNullUiPort, installUiPort, undo } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import type { SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { createRoom } from '../../model/room';

registerAll();

const focusField = vi.fn();
const room = createRoom({ id: 'a', name: 'A', x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3 });

function start(selection: SelectionItem[] = []) {
  const s = createInitialState();
  initStore({
    ...s,
    selection,
    project: { ...s.project, model: { ...s.project.model, rooms: [room] } },
  });
  history.clear();
  focusField.mockClear();
  installUiPort({ ...createNullUiPort(), focusField });
}

const rooms = () => getState().project.model.rooms;

describe('room property commands', () => {
  beforeEach(() => start([{ kind: 'room', roomId: 'a' }]));

  it('each sets its property in one undo step', () => {
    expect(registry.run('room.setName', { roomId: 'a', name: 'Lounge' }).ran).toBe(true);
    expect(registry.run('room.setBaseElevation', { roomId: 'a', base: 1.5 }).ran).toBe(true);
    expect(registry.run('room.setHeight', { roomId: 'a', height: 2.5 }).ran).toBe(true);
    expect(registry.run('room.setSize', { roomId: 'a', width: 5 }).ran).toBe(true);
    expect(registry.run('room.setSize', { roomId: 'a', depth: 6, width: 7 }).ran).toBe(true);
    expect(rooms()[0]).toMatchObject({
      name: 'Lounge',
      base: 1.5,
      height: 2.5,
      width: 7,
      depth: 6,
    });
    expect(history.undoDepth()).toBe(5);
    undo();
    expect(rooms()[0]).toMatchObject({ width: 5, depth: 3 });
  });

  it('a size below the grid is clamped to the grid step (m1)', () => {
    // The default grid is 1 ft.
    expect(registry.run('room.setHeight', { roomId: 'a', height: 0.01 * 0.3048 }).ran).toBe(true);
    expect(rooms()[0]!.height).toBeCloseTo(0.3048, 6);
    expect(registry.run('room.setSize', { roomId: 'a', width: 0.001 }).ran).toBe(true);
    expect(rooms()[0]!.width).toBeCloseTo(0.3048, 6);
  });

  it('a value the room already has adds no step', () => {
    registry.run('room.setHeight', { roomId: 'a', height: 3 });
    expect(history.undoDepth()).toBe(0);
  });

  it('refuses bad arguments and changes nothing', () => {
    const bad: [string, unknown][] = [
      ['room.setName', { roomId: 'a', name: '  ' }],
      ['room.setName', { roomId: 'a' }],
      ['room.setBaseElevation', { roomId: 'a', base: '1' }],
      ['room.setBaseElevation', { roomId: 'a', base: Infinity }],
      ['room.setHeight', { roomId: 'a', height: 0 }],
      ['room.setHeight', { roomId: 'a', height: -1 }],
      ['room.setSize', { roomId: 'a' }],
      ['room.setSize', { roomId: 'a', width: 0 }],
      ['room.setSize', { roomId: 'a', depth: NaN }],
      ['room.setHeight', { height: 2 }],
      ['room.setHeight', null],
      ['room.setHeight', []],
    ];
    for (const [id, args] of bad) {
      expect(registry.run(id, args).reason, `${id} ${JSON.stringify(args)}`).toBe('bad-args');
    }
    expect(registry.run('room.setHeight', { roomId: 'nope', height: 2 }).reason).toBe('disabled');
    expect(rooms()[0]).toEqual(room);
    expect(history.undoDepth()).toBe(0);
  });

  it('without arguments each focuses its Inspector field and changes nothing', () => {
    const fields: [string, string][] = [
      ['room.setName', 'room.name'],
      ['room.setBaseElevation', 'room.base'],
      ['room.setHeight', 'room.height'],
      ['room.setSize', 'room.width'],
    ];
    for (const [id, field] of fields) {
      focusField.mockClear();
      expect(registry.run(id)).toEqual({ ran: true });
      expect(focusField).toHaveBeenCalledExactlyOnceWith(field);
    }
    expect(history.undoDepth()).toBe(0);
  });

  it('without arguments they are disabled unless exactly one item is selected', () => {
    start([]);
    expect(registry.run('room.setHeight').reason).toBe('disabled');
    start([
      { kind: 'room', roomId: 'a' },
      { kind: 'surface', roomId: 'a', face: 'east' },
    ]);
    expect(registry.run('room.setHeight').reason).toBe('disabled');
    expect(focusField).not.toHaveBeenCalled();
  });
});

describe('surface type commands', () => {
  beforeEach(() => start([{ kind: 'surface', roomId: 'a', face: 'east' }]));

  it('setType overrides, resetType restores, each one undo step', () => {
    expect(
      registry.run('surface.setType', { roomId: 'a', face: 'east', type: 'internalWall' }).ran,
    ).toBe(true);
    expect(rooms()[0]!.typeOverrides).toEqual({ east: 'internalWall' });
    expect(registry.run('surface.resetType', { roomId: 'a', face: 'east' }).ran).toBe(true);
    expect(rooms()[0]!.typeOverrides).toEqual({});
    expect(history.undoDepth()).toBe(2);
    undo();
    expect(rooms()[0]!.typeOverrides).toEqual({ east: 'internalWall' });
  });

  it('a reset with no override adds no step', () => {
    registry.run('surface.resetType', { roomId: 'a', face: 'east' });
    expect(history.undoDepth()).toBe(0);
  });

  it('refuses bad arguments', () => {
    for (const [id, args] of [
      ['surface.setType', { roomId: 'a', face: 'east', type: 'door' }],
      ['surface.setType', { roomId: 'a', face: 'east' }],
      ['surface.setType', { roomId: 'a', face: 'up', type: 'roof' }],
      ['surface.setType', { face: 'east', type: 'roof' }],
      ['surface.resetType', { roomId: 'a', face: 'side' }],
      ['surface.resetType', 5],
    ] as [string, unknown][]) {
      expect(registry.run(id, args).reason, `${id} ${JSON.stringify(args)}`).toBe('bad-args');
    }
    expect(history.undoDepth()).toBe(0);
  });

  it('without arguments each focuses its field when one surface is selected', () => {
    expect(registry.run('surface.setType')).toEqual({ ran: true });
    expect(focusField).toHaveBeenLastCalledWith('surface.type');
    expect(registry.run('surface.resetType')).toEqual({ ran: true });
    expect(focusField).toHaveBeenLastCalledWith('surface.reset');
    expect(history.undoDepth()).toBe(0);
  });

  it('without arguments they are disabled for a room or no selection', () => {
    start([{ kind: 'room', roomId: 'a' }]);
    expect(registry.run('surface.setType').reason).toBe('disabled');
    start([]);
    expect(registry.run('surface.resetType').reason).toBe('disabled');
  });
});
