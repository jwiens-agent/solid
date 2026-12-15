// T32 AC3 and AC4: selection.snapToGrid (D58, Q25, Q30, Q31, D63).
import { findConflicts, formatSequence, serializeOverrides, type StorageLike } from '@solid/keymap';
import { browserReserved, parseSequence } from '@solid/keymap';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createContext, createNullUiPort, installUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { KEYMAP_KEY, createBindingsStore, tableInputs } from '../../keyboard/bindings';
import { checkSurfaceInvariants } from '../../model/invariants';
import { isOnGrid } from '../../model/gridSnap';
import { addRoom } from '../../model/ops';
import { deriveSurfaces } from '../../model/surfaces';
import type { FaceKey } from '../../model/types';

registerAll();

const notify = vi.fn();
const CHORD = formatSequence(parseSequence('Ctrl+Shift+G'));
const room = (id: string, x: number, width: number, extra: Record<string, number> = {}) => ({
  id,
  name: id,
  x,
  y: 0,
  width,
  depth: 3,
  base: 0,
  height: 3,
  ...extra,
});
const S = (roomId: string, face: FaceKey): SelectionItem => ({ kind: 'surface', roomId, face });
const R = (roomId: string): SelectionItem => ({ kind: 'room', roomId });
const find = (id: string) => getState().project.model.rooms.find((r) => r.id === id)!;
const run = (id: string) => registry.run(id, undefined, 'test');

function start(rooms: ReturnType<typeof room>[], snap = true, gridSize = 0.5) {
  const base = createInitialState();
  initStore({ ...base, project: { ...base.project, settings: { units: 'SI', gridSize, snap } } });
  createContext().transact('t', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
  history.clear();
  notify.mockClear();
  installUiPort({ ...createNullUiPort(), notify });
}

beforeEach(() => localStorage.clear());

describe('selection.snapToGrid', () => {
  it('is disabled with an empty selection', () => {
    start([room('A', 0.2, 4)]);
    expect(run('selection.snapToGrid')).toMatchObject({ ran: false, reason: 'disabled' });
  });

  it('puts every face of each selected room on a line, in one undo step', () => {
    start([room('A', 0.2, 4.1, { y: 0.3, base: 0.1, height: 3.2 }), room('B', 9.1, 3.9)]);
    createContext().setSelection([R('A'), R('B')]);
    expect(run('selection.snapToGrid')).toEqual({ ran: true });
    for (const id of ['A', 'B']) {
      const r = find(id);
      for (const v of [r.x, r.y, r.base, r.x + r.width, r.y + r.depth, r.base + r.height]) {
        expect(isOnGrid(v, 0.5), `${id} ${v}`).toBe(true);
      }
    }
    expect(history.undoDepth()).toBe(1);
    run('edit.undo');
    expect(find('A')).toMatchObject({ x: 0.2, width: 4.1, y: 0.3 });
    expect(find('B')).toMatchObject({ x: 9.1, width: 3.9 });
    expect(history.canUndo()).toBe(false);
  });

  it('runs with snapping off (Q30)', () => {
    start([room('A', 0.2, 4.1)], false);
    createContext().setSelection([R('A')]);
    expect(run('selection.snapToGrid')).toEqual({ ran: true });
    expect([find('A').x, find('A').width]).toEqual([0, 4.5]);
  });

  it('a room thinner than half a step ends exactly one step thick', () => {
    start([room('A', 0.1, 0.2)]);
    createContext().setSelection([R('A')]);
    run('selection.snapToGrid');
    expect([find('A').x, find('A').width]).toEqual([0, 0.5]);
  });

  it('a wall shared with an unselected room moves in both rooms and stays shared', () => {
    start([room('A', 0, 4.3), room('B', 4.3, 4)]);
    createContext().setSelection([R('A')]);
    run('selection.snapToGrid');
    expect(find('A').width).toBe(4.5);
    expect(find('B')).toMatchObject({ x: 4.5, width: 3.8 });
    expect(
      deriveSurfaces(getState().project.model)
        .get('A:east')!
        .partners.map((p) => p.surfaceId),
    ).toEqual(['B:west']);
    expect(checkSurfaceInvariants(getState().project.model)).toEqual([]);
    expect(history.undoDepth()).toBe(1);
  });

  it('a selected surface goes to its nearest line; mixed selections snap only the rooms (D38)', () => {
    start([room('A', 0.2, 4.1), room('B', 9.1, 3.9)]);
    createContext().setSelection([S('A', 'east')]);
    run('selection.snapToGrid');
    expect(find('A')).toMatchObject({ x: 0.2, width: 4.3 }); // east 4.3 -> 4.5
    expect(find('B')).toMatchObject({ x: 9.1 });
    createContext().setSelection([R('B'), S('A', 'west')]);
    run('selection.snapToGrid');
    expect(find('A').x).toBe(0.2); // surface ignored: a room is selected
    expect(find('B').x).toBe(9);
  });

  it('nothing to do adds no undo step', () => {
    start([room('A', 0, 4)]);
    createContext().setSelection([R('A')]);
    expect(run('selection.snapToGrid')).toEqual({ ran: true });
    expect(history.canUndo()).toBe(false);
    expect(notify).not.toHaveBeenCalled();
  });

  it('the clamp case leaves the face clamped and names the blocking room (Q25)', () => {
    start([room('A', 0, 4.6), room('Thin', 4.6, 1.2)], true, 1);
    createContext().setSelection([R('A')]);
    run('selection.snapToGrid');
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify.mock.calls[0]![0]).toContain('Thin');
    expect(checkSurfaceInvariants(getState().project.model)).toEqual([]);
    expect(history.undoDepth()).toBe(1);
  });

  it('has a toolbar entry in the edit group', () => {
    expect(registry.get('selection.snapToGrid')?.toolbar).toMatchObject({ group: 'edit' });
  });
});

// D58, AC3, Q25: the result must not depend on the order the rooms were selected in.
describe('selection order does not matter (D58, AC3, Q25)', () => {
  const box = (id: string, x: number, width: number, y = 0, depth = 3) =>
    room(id, x, width, { y, depth });
  const planes = (ids: string[]) =>
    Object.fromEntries(
      ids.map((id) => {
        const r = find(id);
        return [id, { x: [r.x, r.x + r.width], y: [r.y, r.y + r.depth] }];
      }),
    );
  const partnersOf = (surface: string) =>
    deriveSurfaces(getState().project.model)
      .get(surface)!
      .partners.map((p) => p.surfaceId);

  function check(
    rooms: ReturnType<typeof room>[],
    g: number,
    order: string[],
    expected: Record<string, { x: number[]; y: number[] }>,
    sharedWalls: [string, string][],
  ) {
    start(rooms, true, g);
    createContext().setSelection(order.map(R));
    expect(run('selection.snapToGrid')).toEqual({ ran: true });
    expect(planes(Object.keys(expected))).toEqual(expected);
    for (const [a, b] of sharedWalls) expect(partnersOf(a)).toEqual([b]);
    expect(notify).not.toHaveBeenCalled();
    expect(checkSurfaceInvariants(getState().project.model)).toEqual([]);
    expect(history.undoDepth()).toBe(1);
    const after = getState().project.model;
    expect(run('selection.snapToGrid')).toEqual({ ran: true });
    expect(getState().project.model).toBe(after);
    expect(history.undoDepth()).toBe(1);
    expect(notify).not.toHaveBeenCalled();
    run('edit.undo');
    expect(history.canUndo()).toBe(false);
  }

  const orders = [
    ['A', 'B', 'C'],
    ['C', 'B', 'A'],
    ['B', 'A', 'C'],
    ['B', 'C', 'A'],
  ];

  it.each(orders)('chain A[0,4.6] B[4.6,5.6] C[5.6,6.6] on 1 m, order %s,%s,%s', (...order) => {
    check(
      [box('A', 0, 4.6), box('B', 4.6, 1), box('C', 5.6, 1)],
      1,
      order,
      {
        A: { x: [0, 5], y: [0, 3] },
        B: { x: [5, 6], y: [0, 3] },
        C: { x: [6, 7], y: [0, 3] },
      },
      [
        ['A:east', 'B:west'],
        ['B:east', 'C:west'],
      ],
    );
  });

  it.each([
    ['A', 'B'],
    ['B', 'A'],
  ])('overlapping y extents keep the shared wall, order %s,%s', (...order) => {
    check(
      [box('A', 0, 4.6, 0.6, 2), box('B', 4.6, 1.2, 0.7, 0.2)],
      1,
      order,
      { A: { x: [0, 5], y: [1, 3] }, B: { x: [5, 6], y: [1, 2] } },
      [['A:east', 'B:west']],
    );
  });

  it.each(orders.map((o) => o))('a 0.5 m closet on a 0.5 m grid, order %s,%s,%s', (...order) => {
    check(
      [box('A', 0.1, 3.1), box('B', 3.2, 0.5), box('C', 3.7, 3)],
      0.5,
      order,
      {
        A: { x: [0, 3], y: [0, 3] },
        B: { x: [3, 3.5], y: [0, 3] },
        C: { x: [3.5, 6.5], y: [0, 3] },
      },
      [
        ['A:east', 'B:west'],
        ['B:east', 'C:west'],
      ],
    );
  });

  it('a room that clamped nothing is not named; the unselected thin room is', () => {
    start([box('A', 0, 4.6), box('B', 4.6, 1), box('Thin', 5.6, 1.2)], true, 1);
    createContext().setSelection([R('B'), R('A')]);
    run('selection.snapToGrid');
    expect(notify).toHaveBeenCalledTimes(1);
    const text = String(notify.mock.calls[0]![0]);
    expect(text).toContain('Thin');
    expect(text).not.toMatch(/\bA\b/);
  });
});

describe('default binding (D63, Q31)', () => {
  it('maps Ctrl+Shift+G to selection.snapToGrid with no conflict and no reserved chord', () => {
    expect(registry.get('selection.snapToGrid')?.defaultKeys).toEqual(['Ctrl+Shift+G']);
    const { defaults } = tableInputs();
    expect(findConflicts(defaults)).toEqual([]);
    const mine = defaults.filter((b) => b.command === 'selection.snapToGrid');
    expect(mine.map((b) => formatSequence(b.keys))).toEqual([CHORD]);
    expect(mine.every((b) => !browserReserved(b.keys))).toBe(true);
    expect(browserReserved(parseSequence('Ctrl+Shift+G'))).toBe(false);
  });

  it('a saved override that already uses Ctrl+Shift+G keeps it; the new default loads unbound with one message (Q19, D46)', () => {
    const data = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    };
    data.set(KEYMAP_KEY, serializeOverrides({ 'view.home': ['Ctrl+Shift+G'] }));
    const store = createBindingsStore({ storage });
    const holders = store
      .bindings()
      .filter((b) => formatSequence(b.keys) === CHORD)
      .map((b) => b.command);
    expect(holders).toEqual(['view.home']);
    expect(store.bindings().some((b) => b.command === 'selection.snapToGrid')).toBe(false);
    const notices = store.loadNotices();
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain('Snap selection to grid');
  });
});

describe('round 2: original partner sets, one target per plane, real blockers only', () => {
  const box = (id: string, x: number, width: number, y = 0, depth = 3) =>
    room(id, x, width, { y, depth });
  const ext = (id: string) => {
    const r = find(id);
    return { x: [r.x, r.x + r.width], y: [r.y, r.y + r.depth] };
  };
  const partners = (surface: string) =>
    deriveSurfaces(getState().project.model)
      .get(surface)!
      .partners.map((p) => p.surfaceId);
  const orderings = (ids: string[]): string[][] => [ids, [...ids].reverse()];

  // F1: C only touches A part-way through the snap, so it is not a partner and must not move.
  it.each(orderings(['A']))(
    'F1: an unselected room that is not an original partner stays put',
    () => {
      const c = box('C', 2.7, 1.3, 4.4, 2);
      start([box('A', 0.6, 2, 0, 4.4), c], true, 1);
      const before = find('C');
      createContext().setSelection([R('A')]);
      expect(run('selection.snapToGrid')).toEqual({ ran: true });
      expect(ext('A')).toEqual({ x: [1, 3], y: [0, 4] });
      expect(find('C')).toEqual(before);
      expect(notify).not.toHaveBeenCalled();
      expect(history.undoDepth()).toBe(1);
    },
  );

  // Q25: the notice names only the unselected room that stopped the face.
  it.each(orderings(['A', 'B']))('Q25: the notice names only Thin, order %s,%s', (...order) => {
    start([box('A', 0, 4.6), box('B', 4.6, 1), box('Thin', 5.6, 1.2)], true, 1);
    createContext().setSelection(order.map(R));
    expect(run('selection.snapToGrid')).toEqual({ ran: true });
    expect(notify).toHaveBeenCalledTimes(1);
    const text = String(notify.mock.calls[0]![0]);
    expect(text).toMatch(/\bThin\b/);
    expect(text).not.toMatch(/\b[AB]\b/);
    expect(history.undoDepth()).toBe(1);
  });

  // Thin room: both rooms ask for the plane at 0.3; it gets one target (1), no notice.
  it.each(orderings(['A', 'B']))(
    'thin rooms: shared plane gets one target, order %s,%s',
    (...order) => {
      start([box('A', 0.1, 0.2), box('B', 0.3, 1.8)], true, 1);
      createContext().setSelection(order.map(R));
      expect(run('selection.snapToGrid')).toEqual({ ran: true });
      expect(ext('A').x).toEqual([0, 1]);
      expect(ext('B').x).toEqual([1, 2]);
      expect(partners('A:east')).toEqual(['B:west']);
      expect(notify).not.toHaveBeenCalled();
      expect(history.undoDepth()).toBe(1);
      const after = getState().project.model;
      run('selection.snapToGrid');
      expect(getState().project.model).toBe(after);
      expect(history.undoDepth()).toBe(1);
    },
  );
});
