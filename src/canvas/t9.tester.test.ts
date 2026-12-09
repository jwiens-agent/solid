// Tester's independent tests for T9 (canvas, camera, pointer routing, grid). Black-box over the
// exported API; they do not reuse the developer's test helpers.
import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../core/state';
import { box, modelOf } from '../model/testFixtures';
import { CameraController, MAX_DISTANCE, MIN_DISTANCE, orbitPivot } from './camera';
import { snapPoint, snapValue } from './grid';
import { DRAG_THRESHOLD_PX, PointerRouter, type PointerInput } from './pointer';
import type { Tool } from './tools/types';

const O = { x: 0, y: 0, z: 0 };
const dirOf = (c: CameraController) => c.direction(new Vector3()).clone();

function ev(over: Partial<PointerInput> = {}): PointerInput {
  return {
    pointerId: 1,
    button: 0,
    x: 100,
    y: 100,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ...over,
  };
}

function setup(bound: (i: PointerInput) => string | null, toolsEnabled = true) {
  const controller = new CameraController();
  const calls: string[] = [];
  const tool: Tool = {
    id: 'select',
    pointerDown: () => calls.push('down'),
    pointerMove: () => calls.push('move'),
    pointerUp: () => calls.push('up'),
    click: () => calls.push('click'),
    cancel: () => calls.push('cancel'),
  };
  const router = new PointerRouter({
    controller,
    gestureFor: bound,
    pivot: () => O,
    zoomAnchor: () => O,
    viewportHeight: () => 600,
    tool: () => tool,
    toolsEnabled: () => toolsEnabled,
    ground: () => ({ x: 0, y: 0 }),
  });
  return { controller, router, calls };
}

describe('camera controller (tester)', () => {
  it('pan keeps direction and distance, moves target', () => {
    const c = new CameraController();
    const d0 = dirOf(c);
    const dist0 = c.distance();
    const t0 = c.target.clone();
    c.pan(40, -25, 600);
    expect(dirOf(c).distanceTo(d0)).toBeLessThan(1e-9);
    expect(c.distance()).toBeCloseTo(dist0, 9);
    expect(c.target.distanceTo(t0)).toBeGreaterThan(0.01);
  });

  it('orbit about an off-origin pivot keeps the distance to that pivot', () => {
    const c = new CameraController();
    const pivot = { x: 3, y: 2, z: 1 };
    const p = new Vector3(pivot.x, pivot.y, pivot.z);
    const before = c.position.distanceTo(p);
    const d0 = dirOf(c);
    c.orbit(120, 35, pivot);
    expect(c.position.distanceTo(p)).toBeCloseTo(before, 6);
    expect(dirOf(c).distanceTo(d0)).toBeGreaterThan(0.1);
  });

  it('orbit never flips past the poles, however far you drag', () => {
    const c = new CameraController();
    for (const dy of [100000, -100000]) {
      c.orbit(0, dy, O);
      expect(Math.abs(dirOf(c).z)).toBeLessThan(1);
      expect(Number.isFinite(c.position.x + c.position.y + c.position.z)).toBe(true);
    }
  });

  it('zoom changes distance but not direction, clamps, and ignores garbage', () => {
    const c = new CameraController();
    const d0 = dirOf(c);
    const dist0 = c.distance();
    c.zoomWheel(-200, O);
    expect(c.distance()).toBeLessThan(dist0);
    expect(dirOf(c).distanceTo(d0)).toBeLessThan(1e-9);
    c.zoomWheel(1e9, O);
    expect(c.distance()).toBeLessThanOrEqual(MAX_DISTANCE + 1e-6);
    c.zoomWheel(-1e9, O);
    expect(c.distance()).toBeGreaterThanOrEqual(MIN_DISTANCE - 1e-9);
    const snap = c.position.clone();
    c.zoomWheel(NaN, O);
    c.zoomAt(-1, O);
    c.pan(NaN, 1, 600);
    c.pan(1, 1, 0);
    c.orbit(Infinity, 0, O);
    c.orbit(1, 1, { x: NaN, y: 0, z: 0 });
    expect(c.position.equals(snap)).toBe(true);
  });

  it('notifies listeners on change, stops after unsubscribe', () => {
    const c = new CameraController();
    const fn = vi.fn();
    const off = c.onChange(fn);
    c.pan(5, 5, 600);
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    c.pan(5, 5, 600);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('orbitPivot: selection box beats model box; result is a fresh object', () => {
    const a = box(0, 0, 4, 4, 0, 3, 'a');
    const b = box(10, 20, 2, 2, 0, 3, 'b');
    const s = createInitialState();
    const state = {
      ...s,
      project: { ...s.project, model: modelOf(a, b) },
      selection: [{ kind: 'room' as const, roomId: 'b' }],
    };
    expect(orbitPivot(state)).toEqual({ x: 11, y: 21, z: 1.5 });
    expect(orbitPivot(state)).not.toBe(orbitPivot(state));
    // a selection that names no existing room falls back to the model box
    const stale = { ...state, selection: [{ kind: 'room' as const, roomId: 'gone' }] };
    expect(orbitPivot(stale)).toEqual({ x: 6, y: 11, z: 1.5 });
  });
});

describe('snap (tester)', () => {
  it('snaps to the grid, returns new object, respects snap=false and bad sizes', () => {
    const p = { x: 1.26, y: -0.74 };
    const out = snapPoint(p, { gridSize: 0.5, snap: true });
    expect(out).toEqual({ x: 1.5, y: -0.5 });
    expect(out).not.toBe(p);
    expect(p).toEqual({ x: 1.26, y: -0.74 });
    expect(snapPoint(p, { gridSize: 0.5, snap: false })).toEqual(p);
    for (const g of [0, -1, NaN]) expect(snapValue(1.26, { gridSize: g, snap: true })).toBe(1.26);
  });
});

describe('pointer routing (tester)', () => {
  const shiftLeftPan = (i: PointerInput) => (i.button === 0 && i.shiftKey ? 'pan' : null);

  it('a bound left press with movement within the threshold is a click for the tool, camera unmoved', () => {
    const { router, controller, calls } = setup(shiftLeftPan);
    const p0 = controller.position.clone();
    router.pointerDown(ev({ shiftKey: true }));
    router.pointerMove(ev({ shiftKey: true, x: 100 + DRAG_THRESHOLD_PX, y: 100 }));
    router.pointerUp(ev({ shiftKey: true, x: 100 + DRAG_THRESHOLD_PX }));
    expect(controller.position.equals(p0)).toBe(true);
    expect(calls).toEqual(['down', 'up', 'click']);
    expect(router.toolEventCounts().click).toBe(1);
  });

  it('beyond the threshold it pans and the tool sees nothing', () => {
    const { router, controller, calls } = setup(shiftLeftPan);
    const p0 = controller.position.clone();
    router.pointerDown(ev({ shiftKey: true }));
    router.pointerMove(ev({ shiftKey: true, x: 130, y: 100 }));
    router.pointerUp(ev({ shiftKey: true, x: 130 }));
    expect(controller.position.distanceTo(p0)).toBeGreaterThan(0.01);
    expect(calls).toEqual([]);
    expect(router.isBusy()).toBe(false);
  });

  it('unbound plain left/right go to the tool, never move the camera', () => {
    const { router, controller, calls } = setup(() => null);
    const p0 = controller.position.clone();
    for (const button of [0, 2]) {
      router.pointerDown(ev({ button }));
      router.pointerMove(ev({ button, x: 200, y: 180 }));
      router.pointerUp(ev({ button, x: 200, y: 180 }));
    }
    expect(controller.position.equals(p0)).toBe(true);
    expect(calls.filter((c) => c === 'down')).toHaveLength(2);
  });

  it('a middle gesture starts immediately and a second pointer is refused mid-gesture', () => {
    const { router, controller } = setup((i) => (i.button === 1 ? 'pan' : null));
    const p0 = controller.position.clone();
    expect(router.pointerDown(ev({ button: 1 }))).toBe(true);
    expect(router.pointerDown(ev({ button: 0, pointerId: 2 }))).toBe(false);
    router.pointerMove(ev({ button: 1, x: 101, y: 100 }));
    expect(controller.position.distanceTo(p0)).toBeGreaterThan(0);
    router.pointerUp(ev({ button: 1, x: 101 }));
    expect(router.isBusy()).toBe(false);
  });

  it('cancel ends a gesture and cancels a tool press; later moves do not move the camera', () => {
    const { router, controller, calls } = setup((i) => (i.button === 1 ? 'orbit' : null));
    router.pointerDown(ev({ button: 1 }));
    router.cancel();
    const p0 = controller.position.clone();
    router.pointerMove(ev({ button: 1, x: 300, y: 300 }));
    expect(controller.position.equals(p0)).toBe(true);
    router.pointerDown(ev({ button: 0 }));
    router.cancel();
    expect(calls).toContain('cancel');
    expect(router.isBusy()).toBe(false);
  });

  it('tools get no events when disabled (paste preview); camera gestures still work', () => {
    const { router, controller, calls } = setup((i) => (i.button === 1 ? 'pan' : null), false);
    router.pointerDown(ev({ button: 0 }));
    router.pointerUp(ev({ button: 0 }));
    expect(calls).toEqual([]);
    const p0 = controller.position.clone();
    router.pointerDown(ev({ button: 1 }));
    router.pointerMove(ev({ button: 1, x: 150 }));
    router.pointerUp(ev({ button: 1, x: 150 }));
    expect(controller.position.distanceTo(p0)).toBeGreaterThan(0);
  });

  it('wheel zooms in on negative delta, handles line mode, ignores zero/NaN', () => {
    const { router, controller } = setup(() => null);
    const d0 = controller.distance();
    router.wheel({ deltaY: -100, deltaMode: 0, x: 0, y: 0 });
    const d1 = controller.distance();
    expect(d1).toBeLessThan(d0);
    router.wheel({ deltaY: 0, deltaMode: 0, x: 0, y: 0 });
    router.wheel({ deltaY: NaN, deltaMode: 0, x: 0, y: 0 });
    expect(controller.distance()).toBe(d1);
    router.wheel({ deltaY: 3, deltaMode: 1, x: 0, y: 0 });
    expect(controller.distance()).toBeGreaterThan(d1);
  });
});
