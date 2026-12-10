// Tester cases for T13 round 1 (M1): a partner set moves at most once per run, in the direction
// of the first selected surface of that set. Independent arrangement and order from the dev tests.
import { beforeEach, describe, expect, it } from 'vitest';
import { createContext } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { addRoom } from '../../model/ops';
import { deriveSurfaces, surfaceId } from '../../model/surfaces';
import type { FaceKey } from '../../model/types';
import { partnerSet } from '../../model/ops';

registerAll();

const mk = (id: string, x: number, y: number, width: number, depth: number) => ({
  id,
  name: id,
  x,
  y,
  width,
  depth,
  base: 0,
  height: 3,
});
const S = (roomId: string, face: FaceKey): SelectionItem => ({ kind: 'surface', roomId, face });
const find = (id: string) => getState().project.model.rooms.find((r) => r.id === id)!;
const run = (id: string, args?: unknown) => registry.run(id, args, 'test');
const undoAll = () => {
  let n = 0;
  while (history.canUndo()) {
    run('edit.undo');
    n++;
  }
  return n;
};

beforeEach(() => {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { units: 'SI', gridSize: 0.5, snap: true } },
  });
  // A.east, B.west, C.west share the plane x = 4.
  createContext().transact('t', (m) =>
    [mk('A', 0, 0, 4, 4), mk('B', 4, 0, 4, 2), mk('C', 4, 2, 4, 2)].reduce(addRoom, m),
  );
  history.clear();
});

describe('T13 round 1 tester: partner set moves once', () => {
  it('partnerSet closure holds all three faces, starting with the given one', () => {
    const set = deriveSurfaces(getState().project.model);
    const ids = partnerSet(set, 'B', 'west').map((m) => surfaceId(m.roomId, m.face));
    expect(ids[0]).toBe(surfaceId('B', 'west'));
    expect([...ids].sort()).toEqual(
      [surfaceId('A', 'east'), surfaceId('B', 'west'), surfaceId('C', 'west')].sort(),
    );
  });

  it('C.west then B.west, nudge.right (push out): one step west, one undo step', () => {
    createContext().setSelection([S('C', 'west'), S('B', 'west')]);
    run('nudge.right');
    expect(find('A').width).toBe(3.5);
    expect(find('B')).toMatchObject({ x: 3.5, width: 4.5 });
    expect(find('C')).toMatchObject({ x: 3.5, width: 4.5 });
    expect(undoAll()).toBe(1);
    expect(find('A').width).toBe(4);
  });

  it('B.west + C.west, nudge.left (pull in): one step east only', () => {
    createContext().setSelection([S('B', 'west'), S('C', 'west')]);
    run('nudge.left');
    expect(find('A').width).toBe(4.5);
    expect(find('B')).toMatchObject({ x: 4.5, width: 3.5 });
    expect(find('C')).toMatchObject({ x: 4.5, width: 3.5 });
    expect(undoAll()).toBe(1);
  });

  it('bare surface.push on all three: a single move', () => {
    createContext().setSelection([S('B', 'west'), S('A', 'east'), S('C', 'west')]);
    run('surface.push');
    // First selected is B.west (outward = west), so the plane moves one step west.
    expect(find('A').width).toBe(3.5);
    expect(find('B')).toMatchObject({ x: 3.5, width: 4.5 });
    expect(find('C')).toMatchObject({ x: 3.5, width: 4.5 });
    expect(undoAll()).toBe(1);
  });

  it('A.east then C.west: one move in A.east direction (east)', () => {
    createContext().setSelection([S('A', 'east'), S('C', 'west')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.5);
    expect(find('B').x).toBe(4.5);
    expect(find('C').x).toBe(4.5);
  });
});
