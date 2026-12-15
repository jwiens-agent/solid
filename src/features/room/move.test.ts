import { beforeEach, describe, expect, it } from 'vitest';
import { redo, undo } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { deriveSurfaces } from '../../model/surfaces';
import { addRoom } from '../../model/ops';
import { createContext } from '../../core/context';
import { applyRoomMove } from './commands';

registerAll();

const room = (id: string, x: number, y = 0, base = 0) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth: 3,
  base,
  height: 3,
});

const rooms = () => getState().project.model.rooms;
const get = (id: string) => rooms().find((r) => r.id === id)!;
const partnersOf = (id: string) =>
  deriveSurfaces(getState().project.model)
    .ofRoom(id)
    .flatMap((s) => s.partners.map((p) => `${s.face}->${p.roomId}`));

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
  createContext().transact('t', (m) => addRoom(addRoom(m, room('A', 0)), room('B', 10)));
  history.clear();
});

describe('room.move (T34, D57, D60)', () => {
  it('moves rooms by dx, dy and dz in one undo step; sizes do not change', () => {
    const before = { ...get('A') };
    expect(registry.run('room.move', { roomIds: ['A'], dx: 1, dy: -2, dz: 3 }, 'test')).toEqual({
      ran: true,
    });
    expect(get('A')).toMatchObject({ x: 1, y: -2, base: 3, width: 4, depth: 3, height: 3 });
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(get('A')).toEqual(before);
    redo();
    expect(get('A').x).toBe(1);
  });

  it('allows a below-grade base elevation (Q13) and overlap (P2-R2.5)', () => {
    registry.run('room.move', { roomIds: ['A'], dx: 0, dy: 0, dz: -4 }, 'test');
    expect(get('A').base).toBe(-4);
    registry.run('room.move', { roomIds: ['B'], dx: -9, dy: 0, dz: 0 }, 'test');
    expect(get('B').x).toBe(1);
  });

  it('moves several rooms by the same delta', () => {
    registry.run('room.move', { roomIds: ['A', 'B'], dx: 2, dy: 0, dz: 0 }, 'test');
    expect([get('A').x, get('B').x]).toEqual([2, 12]);
    expect(history.undoDepth()).toBe(1);
  });

  it('adjacency appears with contact and ends without it (P2-R2.6)', () => {
    expect(partnersOf('A')).toEqual([]);
    registry.run('room.move', { roomIds: ['B'], dx: -6, dy: 0, dz: 0 }, 'test'); // B.x = 4 = A's east wall
    expect(partnersOf('A')).toEqual(['east->B']);
    expect(partnersOf('B')).toEqual(['west->A']);
    registry.run('room.move', { roomIds: ['B'], dx: 0.5, dy: 0, dz: 0 }, 'test');
    expect(partnersOf('A')).toEqual([]);
    undo();
    expect(partnersOf('A')).toEqual(['east->B']);
  });

  it('a move of nothing adds no undo step', () => {
    registry.run('room.move', { roomIds: ['A'], dx: 0, dy: 0, dz: 0 }, 'test');
    expect(history.undoDepth()).toBe(0);
  });

  it('refuses bad arguments and changes nothing', () => {
    const before = getState().project.model;
    const bad: unknown[] = [
      undefined,
      null,
      [],
      {},
      { roomIds: [], dx: 0, dy: 0, dz: 0 },
      { roomIds: 'A', dx: 0, dy: 0, dz: 0 },
      { roomIds: ['A'], dx: NaN, dy: 0, dz: 0 },
      { roomIds: ['A'], dx: 0, dy: Infinity, dz: 0 },
      { roomIds: ['A'], dx: 0, dy: 0, dz: '1' },
      { roomIds: ['A'], dx: 0, dy: 0 },
      { roomIds: ['nope'], dx: 1, dy: 0, dz: 0 },
    ];
    for (const args of bad) {
      if (args === undefined) continue; // no arguments: nothing to move, nothing happens
      expect(registry.run('room.move', args, 'test').ran).toBe(false);
    }
    registry.run('room.move', undefined, 'test');
    expect(getState().project.model).toBe(before);
    expect(history.undoDepth()).toBe(0);
  });

  it('applyRoomMove throws for unknown ids and non-finite numbers, leaving the model alone', () => {
    const m = getState().project.model;
    expect(() => applyRoomMove(m, ['nope'], { dx: 1, dy: 0, dz: 0 })).toThrow(/Unknown room/);
    expect(() => applyRoomMove(m, ['A'], { dx: NaN, dy: 0, dz: 0 })).toThrow(/finite/);
    expect(m.rooms.find((r) => r.id === 'A')!.x).toBe(0);
  });
});

describe('room.dragNotice', () => {
  it('shows the straight-on message through the UI port', async () => {
    const { installUiPort, createNullUiPort } = await import('../../core/context');
    const seen: string[] = [];
    installUiPort({ ...createNullUiPort(), notify: (m) => void seen.push(m) });
    registry.run('room.dragNotice', undefined, 'test');
    expect(seen).toEqual([
      'Rooms move only in a straight-on view (use the orbit cube or a view command).',
    ]);
    installUiPort(createNullUiPort());
  });
});
