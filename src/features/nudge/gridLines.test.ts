// T32 AC2: nudges go to grid lines with snapping on (D56, D57) and move whole steps with it off.
import { describe, expect, it } from 'vitest';
import { createContext } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { checkSurfaceInvariants } from '../../model/invariants';
import { addRoom } from '../../model/ops';
import type { FaceKey } from '../../model/types';

registerAll();

const room = (id: string, x: number, y = 0, width = 4) => ({
  id,
  name: id,
  x,
  y,
  width,
  depth: 3,
  base: 0,
  height: 3,
});
const S = (roomId: string, face: FaceKey): SelectionItem => ({ kind: 'surface', roomId, face });
const R = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const find = (id: string) => getState().project.model.rooms.find((r) => r.id === id)!;
const run = (id: string, args?: unknown) => registry.run(id, args, 'test');

function start(rooms: ReturnType<typeof room>[], snap = true, gridSize = 0.5) {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { units: 'SI', gridSize, snap } },
  });
  createContext().transact('t', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
  history.clear();
}

describe('surface nudges to grid lines (D56)', () => {
  it('an off-grid surface goes onto the next line in one press', () => {
    start([room('A', 0, 0, 4.3)]);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.5);
    run('nudge.right');
    expect(find('A').width).toBe(5); // on the grid: one full step
  });

  it('pulling in from an off-grid plane goes to the first line below', () => {
    start([room('A', 0, 0, 4.3)]);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.left');
    expect(find('A').width).toBe(4);
  });

  it('works on a west face, where out is toward -x', () => {
    start([room('A', 0.3)]);
    createContext().setSelection([S('A', 'west')]);
    run('nudge.up'); // out: x 0.3 -> 0
    expect(find('A')).toMatchObject({ x: 0, width: 4.3 });
    run('nudge.up');
    expect(find('A')).toMatchObject({ x: -0.5, width: 4.8 });
  });

  it('Shift goes to the tenth line, counting the first as the first', () => {
    start([room('A', 0, 0, 4.3)]);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.rightLarge');
    expect(find('A').width).toBe(9); // first line 4.5, tenth line 4.5 + 9 * 0.5
  });

  it('a shared wall moves in both rooms (R5.8)', () => {
    start([room('A', 0, 0, 4.3), room('B', 4.3)]);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.5);
    expect(find('B')).toMatchObject({ x: 4.5, width: 3.8 });
    expect(checkSurfaceInvariants(getState().project.model)).toEqual([]);
  });

  it('the R5.9 clamp still holds', () => {
    start([room('A', 0, 0, 4.3), room('B', 4.3, 0, 0.6)]);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.rightLarge'); // wants x 9, B may only shrink to one step
    expect(find('B').width).toBe(0.5);
    expect(find('A').width + find('A').x).toBe(find('B').x);
  });

  it('is one undo step', () => {
    start([room('A', 0, 0, 4.3)]);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.right');
    run('edit.undo');
    expect(find('A').width).toBe(4.3);
    expect(history.canUndo()).toBe(false);
  });

  it('with snapping off moves exactly one or ten steps from where it is', () => {
    start([room('A', 0, 0, 4.3)], false);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.8);
    run('nudge.rightLarge');
    expect(find('A').width).toBe(9.8);
  });

  it('IP grid: an off-grid plane goes to the next 0.3048 m line', () => {
    start([room('A', 0, 0, 4)], true, 0.3048);
    createContext().setSelection([S('A', 'east')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.2672); // 14 * 0.3048
  });
});

describe('room nudges to grid lines (D57)', () => {
  it('an off-grid room comes onto the grid with one press, keeping its size', () => {
    start([room('A', 0.3, 0.2)]);
    createContext().setSelection([R('A')]);
    run('nudge.right');
    expect([find('A').x, find('A').y, find('A').width]).toEqual([0.5, 0.2, 4]);
    run('nudge.up');
    expect([find('A').y, find('A').depth]).toEqual([0.5, 3]);
  });

  it('left and down go to the first line below', () => {
    start([room('A', 0.3, 0.2)]);
    createContext().setSelection([R('A')]);
    run('nudge.left');
    run('nudge.down');
    expect([find('A').x, find('A').y]).toEqual([0, 0]);
  });

  it("the group's lowest corner goes to the line and every room gets one delta", () => {
    start([room('A', 0.3), room('B', 5.2)]);
    createContext().setSelection([R('A'), R('B')]);
    run('nudge.right');
    expect(find('A').x).toBe(0.5); // lowest x 0.3 -> 0.5
    expect(find('B').x).toBe(5.4); // 5.2 + 0.2: keeps the layout, stays off the grid
  });

  it('Shift goes to the tenth line', () => {
    start([room('A', 0.3)]);
    createContext().setSelection([R('A')]);
    run('nudge.rightLarge');
    expect(find('A').x).toBe(5); // 0.5 is the first line, 5 the tenth
  });

  it('with snapping off a room moves exactly one step', () => {
    start([room('A', 0.3)], false);
    createContext().setSelection([R('A')]);
    run('nudge.right');
    expect(find('A').x).toBe(0.8);
  });

  it('an on-grid room moves one full step; a mixed selection still moves the rooms (D38)', () => {
    start([room('A', 0), room('B', 10)]);
    createContext().setSelection([R('A'), S('B', 'east')]);
    run('nudge.right');
    expect(find('A').x).toBe(0.5);
    expect(find('B')).toMatchObject({ x: 10, width: 4 });
    expect(history.undoDepth()).toBe(1);
  });
});
