import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createContext } from '../../core/context';
import * as history from '../../core/history';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import type { SelectionItem } from '../../core/state';
import { addRoom } from '../../model/ops';
import type { FaceKey } from '../../model/types';
import { bindPickHost, type PickRay } from '../picking';
import { getDragPreview, projectOnNormalLine, selectTool } from './select';
import { attachDrawBoxKeys } from './drawBox';
import type { ToolPointerEvent } from './types';

registerAll();

const room = (id: string, x: number) => ({
  id,
  name: id,
  x,
  y: 0,
  width: 4,
  depth: 3,
  base: 0,
  height: 3,
});

/**
 * An oblique parallel view from the south-east. Pointer (px, py) sees the point
 * (px / 10, 1.5, 1.5 + (100 - py) / 10) of the plane y = 1.5, so (40, 100) is the middle of
 * room A's east wall, and every 10 px to the right is 1 m east.
 */
const DIR = { x: -0.2, y: 1, z: -0.5 };
const rayAt = (px: number, py: number): PickRay => {
  const h = { x: px / 10, y: 1.5, z: 1.5 + (100 - py) / 10 };
  return { origin: { x: h.x - 30 * DIR.x, y: h.y - 30 * DIR.y, z: h.z - 30 * DIR.z }, dir: DIR };
};

const ev = (x: number, y: number, over: Partial<ToolPointerEvent> = {}): ToolPointerEvent => ({
  x,
  y,
  ground: null,
  button: 0,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...over,
});

const surf = (roomId: string, face: FaceKey): SelectionItem => ({ kind: 'surface', roomId, face });
const rooms = () => getState().project.model.rooms;
const widthOf = (id: string) => rooms().find((r) => r.id === id)!.width;

function load(settings: { gridSize: number; snap: boolean } = { gridSize: 1, snap: true }) {
  const base = createInitialState();
  initStore({
    ...base,
    project: { ...base.project, settings: { ...base.project.settings, ...settings, units: 'SI' } },
  });
  history.clear();
  createContext().transact('t', (m) => addRoom(addRoom(m, room('A', 0)), room('B', 10)));
  history.clear();
  bindPickHost({ rayAt, groundAt: () => null });
}

beforeEach(() => load());
afterEach(() => {
  selectTool.cancel?.();
  bindPickHost(null);
});

const select = (...items: SelectionItem[]) => createContext().setSelection([...items]);
const pushes = () => history.canUndo();
const drag = (to: number, from = 40) => {
  selectTool.pointerDown?.(ev(from, 100));
  selectTool.pointerMove?.(ev(from + 1, 100));
  selectTool.pointerMove?.(ev(to, 100));
  selectTool.pointerUp?.(ev(to, 100));
};

describe('dragging a selected surface (R5.6, AC1, AC5, AC6)', () => {
  it('2.4 steps out snaps to 2: one surface.push, one undo step', () => {
    select(surf('A', 'east'));
    const log: string[] = [];
    registry.onRun((e) => log.push(e.id));
    drag(40 + 24);
    expect(widthOf('A')).toBe(6);
    expect(log.filter((id) => id === 'surface.push')).toHaveLength(1);
    expect(history.canUndo()).toBe(true);
    registry.run('edit.undo', undefined, 'test');
    expect(widthOf('A')).toBe(4);
    expect(history.canUndo()).toBe(false);
  });

  it('shows a preview while dragging that is not in the store', () => {
    select(surf('A', 'east'));
    selectTool.pointerDown?.(ev(40, 100));
    expect(getDragPreview()).toBeNull();
    selectTool.pointerMove?.(ev(41, 100)); // 1 px: still under the threshold
    expect(getDragPreview()).toBeNull();
    selectTool.pointerMove?.(ev(64, 100));
    const p = getDragPreview();
    expect(p).toMatchObject({ roomId: 'A', face: 'east', distance: 2 });
    expect(p!.model.rooms.find((r) => r.id === 'A')!.width).toBe(6);
    expect(widthOf('A')).toBe(4);
    expect(pushes()).toBe(false);
  });

  it('pulls a face in with a negative distance', () => {
    select(surf('A', 'east'));
    drag(40 - 10);
    expect(widthOf('A')).toBe(3);
  });

  it('with snap off the result is not snapped', () => {
    load({ gridSize: 1, snap: false });
    select(surf('A', 'east'));
    drag(40 + 12);
    expect(widthOf('A')).toBeCloseTo(5.2, 6);
  });

  it('Esc during a drag restores the preview and adds no step', () => {
    select(surf('A', 'east'));
    selectTool.pointerDown?.(ev(40, 100));
    selectTool.pointerMove?.(ev(64, 100));
    expect(getDragPreview()).not.toBeNull();
    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    window.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    expect(getDragPreview()).toBeNull();
    selectTool.pointerUp?.(ev(64, 100));
    expect(widthOf('A')).toBe(4);
    expect(pushes()).toBe(false);
  });

  it('Esc after the tool switched to drawBox mid-drag still cancels the drag (m2, D36)', () => {
    const stop = attachDrawBoxKeys(window); // registered first, as in the app
    try {
      select(surf('A', 'east'));
      selectTool.pointerDown?.(ev(40, 100));
      selectTool.pointerMove?.(ev(64, 100));
      expect(getDragPreview()).not.toBeNull();
      registry.run('room.drawBox', undefined, 'test');
      expect(getState().tool).toBe('drawBox');
      const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
      window.dispatchEvent(esc);
      expect(esc.defaultPrevented).toBe(true);
      expect(getDragPreview()).toBeNull();
      selectTool.pointerUp?.(ev(64, 100));
      expect(widthOf('A')).toBe(4);
      expect(pushes()).toBe(false);
      // Draw box's own Esc still works once no drag is active.
      const esc2 = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
      window.dispatchEvent(esc2);
      expect(esc2.defaultPrevented).toBe(true);
      expect(getState().tool).toBe('select');
    } finally {
      stop();
    }
  });

  it('Esc with no drag is left alone, and cancel() ends a drag', () => {
    const esc = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    window.dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(false);
    select(surf('A', 'east'));
    selectTool.pointerDown?.(ev(40, 100));
    selectTool.pointerMove?.(ev(64, 100));
    selectTool.cancel?.();
    expect(getDragPreview()).toBeNull();
  });

  it('a drag that ends where it began pushes nothing', () => {
    select(surf('A', 'east'));
    drag(40);
    expect(pushes()).toBe(false);
  });

  it('a shared wall drags both rooms and keeps them adjacent (R5.8)', () => {
    createContext().transact('t', (m) => addRoom(m, { ...room('C', 4), width: 3, height: 1 }));
    history.clear();
    select(surf('A', 'east'));
    drag(40 + 10);
    const a = rooms().find((r) => r.id === 'A')!;
    const c = rooms().find((r) => r.id === 'C')!;
    expect(a.x + a.width).toBe(5);
    expect(c.x).toBe(5);
    expect(c.width).toBe(2);
  });
});

describe('mixed selections (D38, AC9)', () => {
  it('a press on a face that is not itself selected drags nothing', () => {
    // Room A is selected as a room; its east face is not in the selection as a surface.
    createContext().setSelection([{ kind: 'room', roomId: 'A' }]);
    drag(64);
    expect(widthOf('A')).toBe(4);
    expect(getDragPreview()).toBeNull();
    // A different surface is selected: pressing on A's east face still drags nothing.
    select(surf('B', 'east'));
    drag(64);
    expect(widthOf('A')).toBe(4);
    expect(pushes()).toBe(false);
  });

  it('with several surfaces selected only the pressed one moves', () => {
    select(surf('A', 'east'), surf('A', 'north'), surf('B', 'east'));
    drag(50);
    expect(widthOf('A')).toBe(5);
    expect(widthOf('B')).toBe(4);
    expect(rooms().find((r) => r.id === 'A')!.depth).toBe(3);
  });

  it('a plain click on a selected surface still selects only it (a press that does not drag)', () => {
    select(surf('A', 'east'), surf('B', 'east'));
    selectTool.pointerDown?.(ev(40, 100));
    selectTool.pointerUp?.(ev(40, 100));
    selectTool.click?.(ev(40, 100));
    expect(getState().selection).toEqual([surf('A', 'east')]);
  });
});

describe('Shift-click on empty space (P1, D38)', () => {
  it('keeps the selection; a plain click on empty space clears it', () => {
    select(surf('A', 'east'));
    bindPickHost({
      rayAt: () => ({ origin: { x: 100, y: 100, z: 100 }, dir: { x: 0, y: 0, z: -1 } }),
      groundAt: () => null,
    });
    selectTool.click?.(ev(500, 500, { shiftKey: true }));
    expect(getState().selection).toEqual([surf('A', 'east')]);
    selectTool.click?.(ev(500, 500));
    expect(getState().selection).toEqual([]);
  });
});

describe('projectOnNormalLine', () => {
  const normal = { x: 1, y: 0, z: 0 };
  const centre = { x: 4, y: 0, z: 0 };
  it('gives the distance along the normal of the closest point', () => {
    const ray = { origin: { x: 9, y: -10, z: 0 }, dir: { x: 0, y: 1, z: 0 } };
    expect(projectOnNormalLine(centre, normal, ray)).toBeCloseTo(5, 9);
  });
  it('is null for a ray parallel to the normal', () => {
    const ray = { origin: { x: 9, y: -10, z: 1 }, dir: { x: 2, y: 0, z: 0 } };
    expect(projectOnNormalLine(centre, normal, ray)).toBeNull();
  });
});

describe('room-first click (T30, D52)', () => {
  it('a click on an unselected room selects the room; then a surface; Shift-click removes the room', () => {
    selectTool.click?.(ev(40, 100)); // A's east wall
    expect(getState().selection).toEqual([{ kind: 'room', roomId: 'A' }]);
    selectTool.click?.(ev(40, 100));
    expect(getState().selection).toEqual([surf('A', 'east')]);
    selectTool.click?.(ev(40, 100, { shiftKey: true })); // the last selected surface goes: A is out
    expect(getState().selection).toEqual([]);
    select({ kind: 'room', roomId: 'A' });
    selectTool.click?.(ev(40, 100, { shiftKey: true })); // Q20: removes the room
    expect(getState().selection).toEqual([]);
  });

  it('a press on a surface of a room-level room does not start a surface drag (D38)', () => {
    select({ kind: 'room', roomId: 'A' });
    selectTool.pointerDown?.(ev(40, 100));
    selectTool.pointerMove?.(ev(64, 100));
    expect(getDragPreview()).toBeNull();
    selectTool.pointerUp?.(ev(64, 100));
    expect(widthOf('A')).toBe(4);
  });

  it('a pick (raycast and rule) takes under 2 ms on 50 rooms (T12 AC5)', () => {
    createContext().transact('t', (m) => {
      let out = m;
      for (let i = 2; i < 50; i++) out = addRoom(out, room(`R${i}`, 20 + i * 5));
      return out;
    });
    expect(rooms()).toHaveLength(50);
    const runs = 500;
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) selectTool.click?.(ev(40 + (i % 7), 100));
    const per = (performance.now() - t0) / runs;
    expect(per).toBeLessThan(2);
  });
});
