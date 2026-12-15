import { beforeEach, describe, expect, it } from 'vitest';
import { pickSurface } from '../../canvas/picking';
import { createContext } from '../../core/context';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { addRoom } from '../../model/ops';
import { deriveSurfaces } from '../../model/surfaces';

registerAll();

const room = (id: string, x: number, height = 3) => ({
  id,
  name: id,
  x,
  y: 0,
  width: 4,
  depth: 3,
  base: 0,
  height,
});
const run = (id: string, args?: unknown) => registry.run(id, args, 'test');
const sel = () => getState().selection;

beforeEach(() => {
  initStore(createInitialState());
  createContext().transact('t', (m) => addRoom(addRoom(m, room('A', 0)), room('B', 10)));
});

describe('T12 tester: selection commands', () => {
  it('selectRoom dedupes rooms of several surfaces and ignores unselected rooms', () => {
    run('selection.selectSurface', { roomId: 'A', face: 'north', toggle: false });
    run('selection.selectSurface', { roomId: 'A', face: 'top', toggle: true });
    expect(run('selection.selectRoom')).toEqual({ ran: true });
    expect(sel()).toEqual([{ kind: 'room', roomId: 'A' }]);
  });
  it('selectRoom with nothing selected is disabled and changes nothing (AC2)', () => {
    expect(run('selection.selectRoom')).toMatchObject({ ran: false, reason: 'disabled' });
    expect(sel()).toEqual([]);
  });
  it('selectSurface rejects an invalid face and leaves selection alone', () => {
    run('selection.selectSurface', { roomId: 'A', face: 'north' });
    expect(run('selection.selectSurface', { roomId: 'A', face: 'up' })).toMatchObject({
      ran: false,
      reason: 'bad-args',
    });
    expect(sel()).toEqual([{ kind: 'surface', roomId: 'A', face: 'north' }]);
  });
  it('clear and selectAll do not add undo steps', () => {
    const before = getState().project.model;
    run('selection.selectAll');
    expect(sel()).toHaveLength(2);
    run('selection.clear');
    expect(sel()).toEqual([]);
    expect(getState().project.model).toBe(before);
  });
  it('registers the default keys from the plan', () => {
    const keys = (id: string) => registry.get(id)?.defaultKeys;
    expect(keys('selection.clear')).toBeUndefined(); // D53: Esc moved to stepUp
    expect(keys('selection.stepUp')).toEqual(['Escape']);
    expect(keys('selection.selectRoom')).toEqual(['s r']);
  });
});

describe('T12 tester: picking', () => {
  it('a taller room in front hides a face behind it; the nearest face wins', () => {
    const rooms = [room('Front', 0, 6), room('Back', 0, 3)].map((r, i) => ({
      ...r,
      y: i === 0 ? 0 : 10,
    }));
    initStore(createInitialState());
    createContext().transact('t', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
    const all = deriveSurfaces(getState().project.model).all;
    // From the south looking north at height 1.5: Front's south wall is hit first.
    const hit = pickSurface(all, { origin: { x: 2, y: -20, z: 1.5 }, dir: { x: 0, y: 1, z: 0 } });
    expect(hit).toMatchObject({ roomId: 'Front', face: 'south' });
    // From the north, Back's north wall is first.
    const hit2 = pickSurface(all, { origin: { x: 2, y: 30, z: 1.5 }, dir: { x: 0, y: -1, z: 0 } });
    expect(hit2).toMatchObject({ roomId: 'Back', face: 'north' });
  });
  it('a ray that misses everything returns null', () => {
    const all = deriveSurfaces(getState().project.model).all;
    expect(
      pickSurface(all, { origin: { x: 50, y: 50, z: 50 }, dir: { x: 0, y: 0, z: 1 } }),
    ).toBeNull();
    expect(pickSurface([], { origin: { x: 0, y: 0, z: 0 }, dir: { x: 1, y: 0, z: 0 } })).toBeNull();
  });
});
