import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createContext, createNullUiPort, installUiPort, undo } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { createInitialState, type SelectionItem } from '../../core/state';
import { getState, initStore } from '../../core/store';
import { NOT_STRAIGHT_ON_MESSAGE } from '../../features/room/commands';
import { addRoom } from '../../model/ops';
import type { Vec3 } from '../../model/types';
import { callProbe } from '../../testing/probes';
import { bindPickHost, type PickRay } from '../picking';
import { selectTool } from './select';
import type { ToolPointerEvent } from './types';

// Tester cases for AC2 (T34): the same fake parallel view as roomDrag.test.ts, own scenarios.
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
const nearTop = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return view({ x: Math.sin(r), y: 0, z: -Math.cos(r) }, 'x', 'y');
};

const ev = (x: number, y: number, button = 0): ToolPointerEvent => ({
  x,
  y,
  ground: null,
  button,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
});
const msgs: string[] = [];
function load(rooms = [room('A', 0.3, 0.2, 0.4), room('B', 10)], snap = true) {
  const base = createInitialState();
  initStore({
    ...base,
    project: {
      ...base.project,
      settings: { ...base.project.settings, gridSize: 1, snap, units: 'SI' },
    },
  });
  history.clear();
  createContext().transact('t', (m) => rooms.reduce((acc, r) => addRoom(acc, r), m));
  history.clear();
  msgs.length = 0;
  installUiPort({ ...createNullUiPort(), notify: (m) => void msgs.push(m) });
}
const sel = (...ids: string[]) =>
  createContext().setSelection(ids.map((roomId): SelectionItem => ({ kind: 'room', roomId })));
const get = (id: string) => getState().project.model.rooms.find((r) => r.id === id)!;
const onGrid = (v: number) => Math.abs(v - Math.round(v)) < 1e-9;
function drag(px: number, py: number, dx: number, dy: number) {
  selectTool.pointerDown?.(ev(px, py));
  selectTool.pointerMove?.(ev(px + 5 * Math.sign(dx || 1), py));
  selectTool.pointerMove?.(ev(px + dx, py + dy));
  selectTool.pointerUp?.(ev(px + dx, py + dy));
}

beforeEach(() => load());
afterEach(() => {
  selectTool.cancel?.();
  bindPickHost(null);
  installUiPort(createNullUiPort());
});

describe('room drag (tester)', () => {
  it('front view: y and size unchanged, x and base on grid lines', () => {
    bindPickHost(FRONT);
    sel('A');
    drag(20, 85, 27, -13);
    const a = get('A');
    expect(a.y).toBe(0.2);
    expect([a.width, a.depth, a.height]).toEqual([4, 3, 3]);
    expect(onGrid(a.x)).toBe(true);
    expect(onGrid(a.base)).toBe(true);
    expect(a.x).not.toBe(0.3);
    expect(a.base).not.toBe(0.4);
    expect(history.undoDepth()).toBe(1);
  });

  it('right view: x unchanged, y and base move onto grid lines', () => {
    load([room('A', 0.3, 0.2, 0.4), room('B', 10, 10)]); // B is not in front of A
    bindPickHost(RIGHT);
    sel('A');
    drag(15, 85, 21, -18);
    const a = get('A');
    expect(a.x).toBe(0.3);
    expect(a.y).not.toBe(0.2);
    expect(a.base).not.toBe(0.4);
    expect(onGrid(a.y)).toBe(true);
    expect(onGrid(a.base)).toBe(true);
  });

  it('snapping off: raw delta, no grid, view axis still untouched', () => {
    load([room('A', 0.3, 0.2, 0.4), room('B', 10)], false);
    bindPickHost(TOP);
    sel('A');
    drag(20, 85, 24, -17);
    const a = get('A');
    expect(a.x).toBeCloseTo(0.3 + 2.4, 9);
    expect(a.y).toBeCloseTo(0.2 + 1.7, 9);
    expect(a.base).toBe(0.4);
  });

  it('a drag of exactly 4 px is a click: nothing moves, no undo step, no message', () => {
    bindPickHost(TOP);
    sel('A');
    selectTool.pointerDown?.(ev(20, 85));
    selectTool.pointerMove?.(ev(24, 85));
    selectTool.pointerUp?.(ev(24, 85));
    expect(get('A').x).toBe(0.3);
    expect(history.undoDepth()).toBe(0);
    expect(msgs).toEqual([]);
  });

  it('0.9 degrees off the top view still moves; 1.5 degrees does not and says so', () => {
    bindPickHost(nearTop(0.9));
    sel('A');
    drag(20, 85, 24, -17);
    expect(get('A').x).not.toBe(0.3);
    expect(msgs).toEqual([]);
    load();
    bindPickHost(nearTop(1.5));
    sel('A');
    drag(20, 85, 24, -17);
    expect(get('A').x).toBe(0.3);
    expect(msgs).toEqual([NOT_STRAIGHT_ON_MESSAGE]);
  });

  it('oblique: one message per drag, not per move; nothing changes; no undo step', () => {
    bindPickHost(OBLIQUE);
    sel('A');
    selectTool.pointerDown?.(ev(20, 85));
    for (let i = 1; i <= 10; i++) selectTool.pointerMove?.(ev(20 + i * 6, 85));
    selectTool.pointerUp?.(ev(80, 85));
    expect(msgs).toEqual([NOT_STRAIGHT_ON_MESSAGE]);
    expect(get('A').x).toBe(0.3);
    drag(20, 85, 60, 0);
    expect(msgs).toEqual([NOT_STRAIGHT_ON_MESSAGE, NOT_STRAIGHT_ON_MESSAGE]);
    expect(history.undoDepth()).toBe(0);
    expect((callProbe('roomDrag') as { notices: number }).notices).toBeGreaterThanOrEqual(2);
  });

  it('Q22: a press-drag on an unselected room does not move it, in top, front and right', () => {
    for (const [v, px, py] of [
      [TOP, 20, 85],
      [FRONT, 20, 85],
      [RIGHT, 15, 85],
    ] as const) {
      load([room('A', 0.3, 0.2, 0.4), room('B', 10, 10)]);
      bindPickHost(v);
      createContext().setSelection([]);
      drag(px, py, 40, -30);
      expect([get('A').x, get('A').y, get('A').base]).toEqual([0.3, 0.2, 0.4]);
      expect(history.undoDepth()).toBe(0);
    }
  });

  it('with A selected, a press-drag on unselected B moves neither', () => {
    load([room('A', 0.3, 0.2, 0.4), room('B', 8, 0.2, 0.4)]);
    bindPickHost(TOP);
    sel('A');
    drag(100, 85, 30, -20); // x=10 is on B (8..12)
    expect(get('A').x).toBe(0.3);
    expect(get('B').x).toBe(8);
    expect(history.undoDepth()).toBe(0);
  });

  it('a right-button press does not start a room drag', () => {
    bindPickHost(TOP);
    sel('A');
    selectTool.pointerDown?.(ev(20, 85, 2));
    selectTool.pointerMove?.(ev(60, 85));
    selectTool.pointerUp?.(ev(60, 85));
    expect(get('A').x).toBe(0.3);
    expect(history.undoDepth()).toBe(0);
  });

  it('two rooms with different corner fractions: one group delta keeps the shared wall (not per-room snapping)', () => {
    load([room('A', 0.3, 0.2, 0.4, 4.4), room('B', 4.7, 0.2, 0.4)]);
    bindPickHost(TOP);
    sel('A', 'B');
    drag(20, 85, 24, 0);
    const [a, b] = [get('A'), get('B')];
    expect(a.x).not.toBe(0.3);
    expect(a.x + a.width).toBeCloseTo(b.x, 9); // the shared wall stays shared
    expect(onGrid(a.x)).toBe(true); // the group's lowest corner is the one that snaps
    expect(b.x - 4.7).toBeCloseTo(a.x - 0.3, 9);
  });

  it('two rooms with a shared wall at off-grid positions keep the wall; one undo moves both back', () => {
    load([room('A', 0.3, 0.2, 0.4), room('B', 4.3, 0.2, 0.4)]);
    bindPickHost(FRONT);
    sel('A', 'B');
    drag(20, 85, 33, -27);
    const [a, b] = [get('A'), get('B')];
    expect(a.x).not.toBe(0.3);
    expect(b.x - a.x).toBeCloseTo(4, 9);
    expect(b.base - a.base).toBeCloseTo(0, 9);
    expect(onGrid(a.x)).toBe(true); // the group's lowest corner
    expect(onGrid(a.base)).toBe(true);
    expect(history.undoDepth()).toBe(1);
    undo();
    expect(get('A').x).toBe(0.3);
    expect(get('B').x).toBe(4.3);
    expect(history.undoDepth()).toBe(0);
  });
});
