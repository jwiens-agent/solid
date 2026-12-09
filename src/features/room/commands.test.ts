import { beforeEach, describe, expect, it } from 'vitest';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { undo, redo } from '../../core/context';

registerAll();

const args = { x: 0, y: 0, width: 4, depth: 3, base: 0, height: 3 };

beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

describe('room.drawBox', () => {
  it('with arguments adds one room in one undo step and returns to select', () => {
    registry.run('room.drawBox');
    expect(getState().tool).toBe('drawBox');
    expect(registry.run('room.drawBox', args, 'test')).toEqual({ ran: true });
    expect(getState().project.model.rooms).toHaveLength(1);
    expect(getState().project.model.rooms[0]).toMatchObject({ ...args, name: 'Room 1' });
    expect(getState().tool).toBe('select');
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(getState().project.model.rooms).toHaveLength(0);
    redo();
    expect(getState().project.model.rooms).toHaveLength(1);
  });

  it('names rooms Room 1, Room 2 ... above the highest number in use', () => {
    registry.run('room.drawBox', args);
    registry.run('room.drawBox', { ...args, x: 10 });
    expect(getState().project.model.rooms.map((r) => r.name)).toEqual(['Room 1', 'Room 2']);
  });

  it('refuses bad arguments and changes nothing', () => {
    for (const bad of [
      null,
      [],
      {},
      { ...args, width: 0 },
      { ...args, height: -1 },
      { ...args, depth: Number.NaN },
      { ...args, base: '0' },
      { ...args, x: Infinity },
    ]) {
      expect(registry.run('room.drawBox', bad).reason, JSON.stringify(bad)).toBe('bad-args');
    }
    expect(getState().project.model.rooms).toHaveLength(0);
    expect(history.undoDepth()).toBe(0);
  });
});
