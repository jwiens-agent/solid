// Tester cases for T13 (independent of the developer's tests): nudge and surface.push through the
// registry, rooms vs surfaces (D38), clamping, undo as one step.
import { beforeEach, describe, expect, it } from 'vitest';
import { createContext } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { addRoom } from '../../model/ops';
import type { FaceKey } from '../../model/types';

registerAll();

const room = (id: string, x: number, y = 0) => ({
  id,
  name: id,
  x,
  y,
  width: 6,
  depth: 4,
  base: 0,
  height: 3,
});
const S = (roomId: string, face: FaceKey): SelectionItem => ({ kind: 'surface', roomId, face });
const R = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const find = (id: string) => getState().project.model.rooms.find((r) => r.id === id)!;
const run = (id: string, args?: unknown) => registry.run(id, args, 'test');
const G = 0.25;

beforeEach(() => {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { units: 'SI', gridSize: G, snap: true } },
  });
  createContext().transact('t', (m) => addRoom(addRoom(m, room('A', 0)), room('B', 20)));
  history.clear();
});

describe('T13 tester: nudge', () => {
  it('room nudge: all four directions, small and large', () => {
    createContext().setSelection([R('A')]);
    run('nudge.up');
    expect([find('A').x, find('A').y]).toEqual([0, G]);
    run('nudge.down');
    run('nudge.down');
    expect(find('A').y).toBeCloseTo(-G, 9);
    run('nudge.leftLarge');
    expect(find('A').x).toBeCloseTo(-10 * G, 9);
    run('nudge.rightLarge');
    run('nudge.rightLarge');
    expect(find('A').x).toBeCloseTo(10 * G, 9);
    run('nudge.upLarge');
    expect(find('A').y).toBeCloseTo(-G + 10 * G, 9);
    expect([find('A').width, find('A').depth]).toEqual([6, 4]);
  });

  it('surface nudge: north wall Up pushes out (+y), Down pulls in; top Up raises', () => {
    createContext().setSelection([S('A', 'north')]);
    run('nudge.up');
    expect(find('A').depth).toBeCloseTo(4 + G, 9);
    run('nudge.down');
    expect(find('A').depth).toBeCloseTo(4, 9);
    createContext().setSelection([S('A', 'top')]);
    run('nudge.right');
    expect(find('A').height).toBeCloseTo(3 + G, 9);
  });

  it('pull in clamps at one grid step, never zero or negative', () => {
    createContext().setSelection([S('A', 'east')]);
    run('nudge.leftLarge');
    run('nudge.leftLarge');
    run('nudge.leftLarge');
    expect(find('A').width).toBeCloseTo(G, 9);
  });

  it('mixed selection: only rooms move, surface of other room untouched, one undo', () => {
    createContext().setSelection([R('A'), S('B', 'east')]);
    run('nudge.right');
    expect(find('A').x).toBeCloseTo(G, 9);
    expect(find('B').width).toBe(6);
    expect(find('B').x).toBe(20);
    expect(run('edit.undo').ran).toBe(true);
    expect(history.canUndo()).toBe(false);
    expect(find('A').x).toBe(0);
    expect(find('B').width).toBe(6);
  });

  it('two surfaces nudge together as one undo step', () => {
    createContext().setSelection([S('A', 'east'), S('B', 'east')]);
    run('nudge.right');
    expect(find('A').width).toBeCloseTo(6 + G, 9);
    expect(find('B').width).toBeCloseTo(6 + G, 9);
    run('edit.undo');
    expect(find('A').width).toBe(6);
    expect(find('B').width).toBe(6);
  });
});

describe('T13 tester: surface.push', () => {
  it('with args pushes that face; negative pulls in; one step each', () => {
    expect(run('surface.push', { roomId: 'A', face: 'east', distance: 1 }).ran).toBe(true);
    expect(find('A').width).toBeCloseTo(7, 9);
    run('surface.push', { roomId: 'A', face: 'east', distance: -2 });
    expect(find('A').width).toBeCloseTo(5, 9);
    run('edit.undo');
    expect(find('A').width).toBeCloseTo(7, 9);
  });

  it('rejects bad args and unknown room', () => {
    expect(run('surface.push', { roomId: 'A', face: 'nope', distance: 1 }).ran).toBe(false);
    expect(run('surface.push', { roomId: 'A', face: 'east', distance: 'x' }).ran).toBe(false);
    expect(run('surface.push', { roomId: 'A', face: 'east', distance: NaN }).ran).toBe(false);
    expect(run('surface.push', { roomId: 'ZZ', face: 'east', distance: 1 })).toMatchObject({
      ran: false,
      reason: 'disabled',
    });
    expect(find('A').width).toBe(6);
  });

  it('without args pushes selected surfaces one step and ignores rooms', () => {
    createContext().setSelection([R('B')]);
    expect(run('surface.push').ran).toBe(false);
    createContext().setSelection([R('B'), S('A', 'west')]);
    expect(run('surface.push').ran).toBe(true);
    expect(find('A').width).toBeCloseTo(6 + G, 9);
    expect(find('B').width).toBe(6);
  });
});
