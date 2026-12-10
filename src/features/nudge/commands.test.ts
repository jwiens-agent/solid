import { beforeEach, describe, expect, it } from 'vitest';
import { createContext } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { addRoom } from '../../model/ops';
import { checkSurfaceInvariants } from '../../model/invariants';
import type { FaceKey } from '../../model/types';

registerAll();

const room = (id: string, x: number, y = 0) => ({
  id,
  name: id,
  x,
  y,
  width: 4,
  depth: 3,
  base: 0,
  height: 3,
});
const S = (roomId: string, face: FaceKey): SelectionItem => ({ kind: 'surface', roomId, face });
const R = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const find = (id: string) => getState().project.model.rooms.find((r) => r.id === id)!;
const run = (id: string, args?: unknown) => registry.run(id, args, 'test');

beforeEach(() => {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { units: 'SI', gridSize: 0.5, snap: true } },
  });
  createContext().transact('t', (m) => addRoom(addRoom(m, room('A', 0)), room('B', 10)));
  history.clear();
});

describe('nudge commands (D11, R5.7, R5.9)', () => {
  it('registers the eight commands with arrow and Shift+arrow defaults', () => {
    const keys = (id: string) => registry.get(id)?.defaultKeys;
    expect(keys('nudge.up')).toEqual(['ArrowUp']);
    expect(keys('nudge.down')).toEqual(['ArrowDown']);
    expect(keys('nudge.left')).toEqual(['ArrowLeft']);
    expect(keys('nudge.right')).toEqual(['ArrowRight']);
    expect(keys('nudge.upLarge')).toEqual(['Shift+ArrowUp']);
    expect(keys('nudge.downLarge')).toEqual(['Shift+ArrowDown']);
    expect(keys('nudge.leftLarge')).toEqual(['Shift+ArrowLeft']);
    expect(keys('nudge.rightLarge')).toEqual(['Shift+ArrowRight']);
  });

  it('is disabled with an empty selection', () => {
    expect(run('nudge.right')).toMatchObject({ ran: false, reason: 'disabled' });
  });

  it('Right pushes a selected surface out one step, Left pulls it in', () => {
    createContext().setSelection([S('A', 'east')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.5);
    run('nudge.left');
    run('nudge.left');
    expect(find('A').width).toBe(3.5);
  });

  it('Up pushes out and Down pulls in, for any face', () => {
    createContext().setSelection([S('A', 'north')]);
    run('nudge.up');
    expect(find('A').depth).toBe(3.5);
    createContext().setSelection([S('A', 'west')]);
    run('nudge.up'); // out on a west face is toward -x
    expect(find('A').x).toBe(-0.5);
    expect(find('A').width).toBe(4.5);
  });

  it('Shift+ArrowLeft moves a surface in 10 steps, clamped at one grid step (AC2)', () => {
    createContext().setSelection([S('A', 'east')]);
    run('nudge.leftLarge');
    expect(find('A').width).toBe(0.5);
    run('nudge.rightLarge');
    expect(find('A').width).toBe(5.5);
  });

  it('with a room selected the arrows move it in plan; Shift moves 10 steps (AC4)', () => {
    createContext().setSelection([R('A')]);
    run('nudge.up');
    expect([find('A').x, find('A').y]).toEqual([0, 0.5]);
    run('nudge.rightLarge');
    expect([find('A').x, find('A').y]).toEqual([5, 0.5]);
    run('nudge.down');
    run('nudge.left');
    expect([find('A').x, find('A').y]).toEqual([4.5, 0]);
    expect(find('A').width).toBe(4);
  });

  it('each nudge is one undo step', () => {
    createContext().setSelection([S('A', 'east'), S('B', 'east')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.5);
    expect(find('B').width).toBe(4.5);
    run('edit.undo');
    expect(find('A').width).toBe(4);
    expect(find('B').width).toBe(4);
    expect(history.canUndo()).toBe(false);
  });

  it('a mixed selection moves only the rooms, in one undo step (D38)', () => {
    createContext().setSelection([R('A'), S('B', 'east')]);
    run('nudge.right');
    expect(find('A').x).toBe(0.5);
    expect(find('B')).toMatchObject({ x: 10, width: 4 });
    run('edit.undo');
    expect(find('A').x).toBe(0);
    expect(history.canUndo()).toBe(false);
  });

  it('keeps the selection', () => {
    const sel = [S('A', 'east')];
    createContext().setSelection(sel);
    run('nudge.right');
    expect(getState().selection).toEqual(sel);
  });

  it('two selected partners of one shared wall move it once', () => {
    createContext().transact('t', (m) => addRoom(m, room('C', 4)));
    history.clear();
    createContext().setSelection([S('A', 'east'), S('C', 'west')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.5);
    expect(find('C')).toMatchObject({ x: 4.5, width: 3.5 });
  });
});

describe('a partner set moves once per run (D38, M1)', () => {
  // A.east, P.west and Q.west share the plane x = 4: P and Q are on the east side of A.
  const three = () => {
    createContext().transact('t', (m) =>
      addRoom(addRoom(m, { ...room('P', 4), depth: 1.5 }), { ...room('Q', 4, 1.5), depth: 1.5 }),
    );
    history.clear();
  };
  const steps = () => {
    let n = 0;
    while (history.canUndo()) {
      registry.run('edit.undo', undefined, 'test');
      n++;
    }
    return n;
  };
  const clean = () => expect(checkSurfaceInvariants(getState().project.model)).toEqual([]);

  it('P.west and Q.west selected: nudge.right moves the plane one step', () => {
    three();
    createContext().setSelection([S('P', 'west'), S('Q', 'west')]);
    run('nudge.right');
    expect(find('A').width).toBe(3.5);
    expect(find('P')).toMatchObject({ x: 3.5, width: 4.5 });
    expect(find('Q')).toMatchObject({ x: 3.5, width: 4.5 });
    clean();
    expect(steps()).toBe(1);
  });

  it('the same selection with a bare surface.push moves one step', () => {
    three();
    createContext().setSelection([S('P', 'west'), S('Q', 'west')]);
    run('surface.push');
    expect(find('A').width).toBe(3.5);
    expect(find('P')).toMatchObject({ x: 3.5, width: 4.5 });
    expect(find('Q')).toMatchObject({ x: 3.5, width: 4.5 });
    clean();
    expect(steps()).toBe(1);
  });

  it("A.east and P.west selected: one move, in A.east's direction", () => {
    three();
    createContext().setSelection([S('A', 'east'), S('P', 'west')]);
    run('nudge.right');
    expect(find('A').width).toBe(4.5);
    expect(find('P')).toMatchObject({ x: 4.5, width: 3.5 });
    expect(find('Q')).toMatchObject({ x: 4.5, width: 3.5 });
    clean();
    expect(steps()).toBe(1);
  });
});

describe('surface.push', () => {
  it('pushes the named face by a distance, as one undo step', () => {
    expect(run('surface.push', { roomId: 'A', face: 'east', distance: 1.25 }).ran).toBe(true);
    expect(find('A').width).toBe(5.25);
    run('edit.undo');
    expect(find('A').width).toBe(4);
  });

  it('with no arguments pushes every selected surface out one step and ignores rooms', () => {
    createContext().setSelection([S('A', 'east'), S('A', 'north'), R('B')]);
    run('surface.push');
    expect(find('A')).toMatchObject({ width: 4.5, depth: 3.5 });
    expect(find('B')).toMatchObject({ x: 10, width: 4, depth: 3 });
  });

  it('is disabled with no selected surface, and a room-only selection does not count', () => {
    expect(run('surface.push').reason).toBe('disabled');
    createContext().setSelection([R('A')]);
    expect(run('surface.push').reason).toBe('disabled');
  });

  it('refuses bad arguments and unknown rooms', () => {
    expect(run('surface.push', { roomId: 'A', face: 'up', distance: 1 }).reason).toBe('bad-args');
    expect(run('surface.push', { roomId: 'A', face: 'east', distance: NaN }).reason).toBe(
      'bad-args',
    );
    expect(run('surface.push', { roomId: 'Z', face: 'east', distance: 1 }).reason).toBe('disabled');
  });

  it('clamps at one grid step', () => {
    run('surface.push', { roomId: 'A', face: 'east', distance: -100 });
    expect(find('A').width).toBe(0.5);
  });
});
