import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createContext, createNullUiPort, installUiPort } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { NOT_STRAIGHT_ON_MESSAGE } from '../../features/room/commands';
import { isOnGrid } from '../../model/gridSnap';
import { addRoom } from '../../model/ops';
import type { FaceKey, Vec3 } from '../../model/types';
import { callProbe } from '../../testing/probes';
import { bindPickHost, type PickRay } from '../picking';
import { getRoomDragPreview } from './roomDrag';
import { getDragPreview, selectTool } from './select';
import type { ToolPointerEvent } from './types';

registerAll();

const room = (id: string, x: number, y = 0, base = 0, width = 4) => ({
  id,
  name: id,
  x,
  y,
  width,
  depth: 3,
  base,
  height: 3,
});

/**
 * A parallel view looking along `dir`. Pointer (px, py) sees the point whose two in-plane
 * coordinates are (px / 10, (100 - py) / 10): h on axis `h`, v on axis `v`, and a ray runs along
 * dir through it, starting 50 m before the plane.
 */
function view(dir: Vec3, h: 'x' | 'y', v: 'y' | 'z') {
  return {
    rayAt(px: number, py: number): PickRay {
      const p: Vec3 = { x: 0, y: 0, z: 0 };
      p[h] = px / 10;
      p[v] = (100 - py) / 10;
      return {
        origin: { x: p.x - 50 * dir.x, y: p.y - 50 * dir.y, z: p.z - 50 * dir.z },
        dir,
      };
    },
    groundAt: () => null,
    viewDirection: () => dir,
  };
}
const TOP = view({ x: 0, y: 0, z: -1 }, 'x', 'y');
const FRONT = view({ x: 0, y: 1, z: 0 }, 'x', 'z');
const RIGHT = view({ x: -1, y: 0, z: 0 }, 'y', 'z');
const OBLIQUE = view({ x: -0.2, y: 1, z: -0.5 }, 'x', 'z');

const ev = (x: number, y: number): ToolPointerEvent => ({
  x,
  y,
  ground: null,
  button: 0,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
});

const msgs: string[] = [];
function load(settings = { gridSize: 1, snap: true }, rooms = [room('A', 0), room('B', 10)]) {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { ...base.project.settings, ...settings, units: 'SI' } },
  });
  history.clear();
  createContext().transact('t', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
  history.clear();
  msgs.length = 0;
  installUiPort({ ...createNullUiPort(), notify: (m) => void msgs.push(m) });
}

const roomSel = (...ids: string[]): SelectionItem[] =>
  ids.map((roomId) => ({ kind: 'room', roomId }));
const select = (items: SelectionItem[]) => createContext().setSelection(items);
const get = (id: string) => getState().project.model.rooms.find((r) => r.id === id)!;

/** A press at (px, py), a drag of (dx, dy) pixels in two moves, and a release. */
function drag(px: number, py: number, dx: number, dy: number, release = true) {
  selectTool.pointerDown?.(ev(px, py));
  selectTool.pointerMove?.(ev(px + Math.sign(dx || 1) * 5, py));
  selectTool.pointerMove?.(ev(px + dx, py + dy));
  if (release) selectTool.pointerUp?.(ev(px + dx, py + dy));
}

beforeEach(() => {
  load();
  bindPickHost(TOP);
});
afterEach(() => {
  selectTool.cancel?.();
  bindPickHost(null);
  installUiPort(createNullUiPort());
});

describe('room drag in a straight-on view (P2-R2, D60)', () => {
  it('top view: moves in x and y only, lowest corner on grid lines, one undo step', () => {
    load(undefined, [room('A', 0.3, 0.2, 1.5), room('B', 10)]);
    select(roomSel('A'));
    // A's roof is at z = 4.5; the press lands on it. 24 px right and 17 px up: 2.4 m, 1.7 m.
    drag(20, 85, 24, -17);
    const a = get('A');
    expect(isOnGrid(a.x, 1)).toBe(true);
    expect(isOnGrid(a.y, 1)).toBe(true);
    expect(a).toMatchObject({ x: 3, y: 2, base: 1.5, width: 4, depth: 3, height: 3 });
    expect(history.canUndo()).toBe(true);
    registry.run('edit.undo', undefined, 'test');
    expect(get('A')).toMatchObject({ x: 0.3, y: 0.2, base: 1.5 });
    expect(history.canUndo()).toBe(false);
  });

  it('front view: moves in x and z only (y is the view axis)', () => {
    bindPickHost(FRONT);
    select(roomSel('A'));
    drag(20, 85, 24, -26); // x +2.4 -> 2, z +2.6 -> 3
    expect(get('A')).toMatchObject({ x: 2, y: 0, base: 3, width: 4, depth: 3, height: 3 });
  });

  it('right view: moves in y and z only (x is the view axis)', () => {
    load(undefined, [room('A', 0), room('B', 10, 10)]); // B is not in front of A
    bindPickHost(RIGHT);
    select(roomSel('A'));
    drag(15, 85, 24, -26); // y +2.4 -> 2, z +2.6 -> 3
    expect(get('A')).toMatchObject({ x: 0, y: 2, base: 3, width: 4, depth: 3, height: 3 });
  });

  it('with snapping off the move is the raw delta', () => {
    load({ gridSize: 1, snap: false });
    select(roomSel('A'));
    drag(20, 85, 24, 0);
    expect(get('A').x).toBeCloseTo(2.4, 6);
  });

  it('two selected rooms move by one delta and keep their shared wall', () => {
    load(undefined, [room('A', 0.3), room('B', 4.3)]); // B's west wall is A's east wall
    select(roomSel('A', 'B'));
    drag(20, 85, 24, 0);
    const [a, b] = [get('A'), get('B')];
    expect(a.x).toBe(3);
    expect(b.x).toBe(7);
    expect(a.x + a.width).toBe(b.x);
    expect(history.canUndo()).toBe(true);
    registry.run('edit.undo', undefined, 'test');
    expect([get('A').x, get('B').x]).toEqual([0.3, 4.3]);
  });

  it('shows a preview that is not in the store, through getDragPreview', () => {
    select(roomSel('A'));
    selectTool.pointerDown?.(ev(20, 85));
    selectTool.pointerMove?.(ev(21, 85));
    expect(getRoomDragPreview()).toBeNull();
    selectTool.pointerMove?.(ev(44, 85));
    const p = getRoomDragPreview()!;
    expect(p.delta).toEqual({ dx: 2, dy: 0, dz: 0 });
    expect(p.model.rooms.find((r) => r.id === 'A')!.x).toBe(2);
    expect(getDragPreview()!.model).toBe(p.model);
    expect(get('A').x).toBe(0);
    expect(callProbe('roomDrag')).toMatchObject({ moving: true, axis: 'z', dx: 2, dy: 0, dz: 0 });
    selectTool.pointerUp?.(ev(44, 85));
    expect(callProbe('roomDrag')).toMatchObject({ active: false });
  });

  it('below the threshold it is a click: nothing moves', () => {
    select(roomSel('A'));
    selectTool.pointerDown?.(ev(20, 85));
    selectTool.pointerMove?.(ev(23, 85));
    selectTool.pointerUp?.(ev(23, 85));
    expect(get('A').x).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(getRoomDragPreview()).toBeNull();
  });

  it('Esc restores the room and adds no undo step', () => {
    select(roomSel('A'));
    selectTool.pointerDown?.(ev(20, 85));
    selectTool.pointerMove?.(ev(44, 85));
    expect(getRoomDragPreview()).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(getRoomDragPreview()).toBeNull();
    selectTool.pointerUp?.(ev(44, 85));
    expect(get('A').x).toBe(0);
    expect(history.canUndo()).toBe(false);
  });

  it('a press on an unselected room never drags (Q22)', () => {
    select(roomSel('B'));
    drag(20, 85, 24, 0);
    expect(get('A').x).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(msgs).toEqual([]);
  });

  it('a room at surface level keeps the surface drag, not a room drag', () => {
    bindPickHost(FRONT);
    select([{ kind: 'surface', roomId: 'A', face: 'south' as FaceKey }]);
    // Pressing on A's selected south wall pushes that wall (a surface drag): A grows or shrinks
    // in depth, and it does not move.
    drag(20, 85, 0, 0, false);
    expect(callProbe('roomDrag')).toMatchObject({ active: false });
    selectTool.pointerUp?.(ev(20, 85));
    expect(get('A')).toMatchObject({ x: 0, y: 0, base: 0 });
  });
});

describe('room drag in a view that is not straight-on (D59, D60)', () => {
  it('moves nothing and says why once per drag, then once again for the next drag', () => {
    bindPickHost(OBLIQUE);
    select(roomSel('A'));
    // (40, 100) is the middle of A's east wall in this view.
    selectTool.pointerDown?.(ev(40, 100));
    selectTool.pointerMove?.(ev(46, 100));
    selectTool.pointerMove?.(ev(60, 100));
    selectTool.pointerMove?.(ev(80, 100));
    selectTool.pointerUp?.(ev(80, 100));
    expect(msgs).toEqual([NOT_STRAIGHT_ON_MESSAGE]);
    expect(get('A').x).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(getState().selection).toEqual(roomSel('A'));
    selectTool.pointerDown?.(ev(40, 100));
    selectTool.pointerMove?.(ev(60, 100));
    selectTool.pointerUp?.(ev(60, 100));
    expect(msgs).toHaveLength(2);
  });

  it('no message for a click', () => {
    bindPickHost(OBLIQUE);
    select(roomSel('A'));
    selectTool.pointerDown?.(ev(40, 100));
    selectTool.pointerUp?.(ev(40, 100));
    expect(msgs).toEqual([]);
  });
});
