import { PerspectiveCamera } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraController } from './camera';
import {
  DRAG_THRESHOLD_PX,
  PointerRouter,
  PointerTracker,
  groundPointAt,
  type PointerInput,
  type RouterDeps,
} from './pointer';
import type { Tool } from './tools/types';

const input = (over: Partial<PointerInput> = {}): PointerInput => ({
  pointerId: 1,
  button: 0,
  x: 100,
  y: 100,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...over,
});

function setup(gesture: (i: PointerInput) => string | null, toolsEnabled = true) {
  const controller = new CameraController();
  const tool: Tool = {
    id: 'select',
    pointerDown: vi.fn(),
    pointerMove: vi.fn(),
    pointerUp: vi.fn(),
    click: vi.fn(),
    cancel: vi.fn(),
  };
  const pivot = vi.fn(() => ({ x: 0, y: 0, z: 0 }));
  const deps: RouterDeps = {
    controller,
    gestureFor: gesture,
    pivot,
    zoomAnchor: () => ({ x: 0, y: 0, z: 0 }),
    viewportHeight: () => 600,
    tool: () => tool,
    toolsEnabled: () => toolsEnabled,
    ground: () => ({ x: 1, y: 2 }),
  };
  return { router: new PointerRouter(deps), controller, tool, pivot };
}

describe('gesture routing (R4.4, K12)', () => {
  it('a middle press with a bound gesture starts it at once', () => {
    const { router, controller, tool } = setup((i) => (i.button === 1 ? 'pan' : null));
    const t0 = controller.target.clone();
    router.pointerDown(input({ button: 1 }));
    router.pointerMove(input({ button: 1, x: 101, y: 100 }));
    expect(controller.target.distanceTo(t0)).toBeGreaterThan(0);
    router.pointerUp(input({ button: 1, x: 101 }));
    expect(tool.pointerDown).not.toHaveBeenCalled();
    expect(tool.click).not.toHaveBeenCalled();
  });

  it('a left gesture waits for more than 4 px; a click inside that reaches the tool', () => {
    const { router, controller, tool } = setup((i) => (i.shiftKey ? 'pan' : null));
    const before = controller.position.clone();
    router.pointerDown(input({ shiftKey: true }));
    router.pointerMove(input({ shiftKey: true, x: 100 + DRAG_THRESHOLD_PX, y: 100 }));
    router.pointerUp(input({ shiftKey: true, x: 100 + DRAG_THRESHOLD_PX }));
    expect(controller.position.equals(before)).toBe(true);
    expect(tool.pointerDown).toHaveBeenCalledTimes(1);
    expect(tool.pointerUp).toHaveBeenCalledTimes(1);
    expect(tool.click).toHaveBeenCalledTimes(1);
    expect(router.toolEventCounts().click).toBe(1);
  });

  it('a left gesture past 4 px pans, with no tool events', () => {
    const { router, controller, tool } = setup((i) => (i.shiftKey ? 'pan' : null));
    const before = controller.target.clone();
    router.pointerDown(input({ shiftKey: true }));
    router.pointerMove(input({ shiftKey: true, x: 130, y: 100 }));
    router.pointerMove(input({ shiftKey: true, x: 160, y: 100 }));
    router.pointerUp(input({ shiftKey: true, x: 160 }));
    expect(controller.target.distanceTo(before)).toBeGreaterThan(0.01);
    expect(tool.pointerDown).not.toHaveBeenCalled();
    expect(tool.click).not.toHaveBeenCalled();
  });

  it('the pivot of an orbit is read once, when the drag starts', () => {
    const { router, pivot } = setup(() => 'orbit');
    router.pointerDown(input({ button: 1 }));
    router.pointerMove(input({ button: 1, x: 120 }));
    router.pointerMove(input({ button: 1, x: 140 }));
    router.pointerMove(input({ button: 1, x: 160 }));
    expect(pivot).toHaveBeenCalledTimes(1);
  });

  it('a press with no gesture goes to the tool, and a drag is not a click', () => {
    const { router, tool } = setup(() => null);
    router.pointerDown(input());
    router.pointerMove(input({ x: 150 }));
    router.pointerUp(input({ x: 150 }));
    expect(tool.pointerDown).toHaveBeenCalledTimes(1);
    expect(tool.pointerMove).toHaveBeenCalledTimes(1);
    expect(tool.pointerUp).toHaveBeenCalledTimes(1);
    expect(tool.click).not.toHaveBeenCalled();
  });

  it('a plain click goes to the tool as down, up and click, with the ground point', () => {
    const { router, tool } = setup(() => null);
    router.pointerDown(input());
    router.pointerUp(input());
    expect(tool.click).toHaveBeenCalledWith(expect.objectContaining({ ground: { x: 1, y: 2 } }));
    expect(router.toolEventCounts()).toEqual({ down: 1, move: 0, up: 1, click: 1 });
  });

  it('gives the tool nothing while tools are disabled (paste preview)', () => {
    const { router, tool } = setup(() => null, false);
    router.pointerDown(input());
    router.pointerMove(input({ x: 120 }));
    router.pointerUp(input({ x: 120 }));
    expect(tool.pointerDown).not.toHaveBeenCalled();
    expect(router.toolEventCounts()).toEqual({ down: 0, move: 0, up: 0, click: 0 });
  });

  it('a second press while one is held is ignored', () => {
    const { router } = setup((i) => (i.button === 1 ? 'pan' : null));
    expect(router.pointerDown(input({ button: 1 }))).toBe(true);
    expect(router.pointerDown(input({ pointerId: 2, button: 0 }))).toBe(false);
  });

  it('releasing a different button does not end the press', () => {
    const { router } = setup((i) => (i.button === 1 ? 'pan' : null));
    router.pointerDown(input({ button: 1 }));
    router.pointerUp(input({ button: 0 }));
    expect(router.isBusy()).toBe(true);
    router.pointerUp(input({ button: 1 }));
    expect(router.isBusy()).toBe(false);
  });

  it('cancel cancels a tool press without a click, and ends a gesture', () => {
    const { router, tool } = setup((i) => (i.button === 1 ? 'pan' : null));
    router.pointerDown(input());
    router.cancel();
    expect(tool.cancel).toHaveBeenCalledTimes(1);
    expect(tool.click).not.toHaveBeenCalled();
    router.pointerDown(input({ button: 1 }));
    router.cancel();
    expect(router.isBusy()).toBe(false);
    expect(tool.cancel).toHaveBeenCalledTimes(1);
  });

  it('the wheel always zooms, even with no gesture bound; it normalises line mode', () => {
    const { router, controller } = setup(() => null);
    const d0 = controller.distance();
    router.wheel({ deltaY: -100, deltaMode: 0, x: 0, y: 0 });
    const d1 = controller.distance();
    expect(d1).toBeLessThan(d0);
    router.wheel({ deltaY: -3, deltaMode: 1, x: 0, y: 0 });
    expect(controller.distance()).toBeLessThan(d1);
    const d2 = controller.distance();
    router.wheel({ deltaY: Number.NaN, deltaMode: 0, x: 0, y: 0 });
    router.wheel({ deltaY: 0, deltaMode: 0, x: 0, y: 0 });
    expect(controller.distance()).toBe(d2);
  });

  it('a huge wheel delta is capped, so one notch cannot throw the camera away', () => {
    const { router, controller } = setup(() => null);
    const d0 = controller.distance();
    router.wheel({ deltaY: 1e9, deltaMode: 0, x: 0, y: 0 });
    expect(controller.distance()).toBeLessThan(d0 * 10);
  });
});

describe('ground point under the cursor', () => {
  function top() {
    const cam = new PerspectiveCamera(45, 1, 0.1, 1000);
    const c = new CameraController();
    c.position.set(0, 0, 10);
    c.target.set(0, 0, 0);
    // Looking straight down needs a non-parallel up; the controller's own clamp keeps it off the pole.
    c.position.set(0, -0.01, 10);
    c.apply(cam);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    return cam;
  }

  it('the centre of the screen hits the ground under the target', () => {
    const hit = groundPointAt(top(), 0, 0);
    expect(hit?.x).toBeCloseTo(0, 3);
    expect(hit?.y).toBeCloseTo(0, 1);
    expect(hit?.z).toBe(0);
  });

  it('a ray that points above the horizon misses', () => {
    const cam = new PerspectiveCamera(45, 1, 0.1, 1000);
    const c = new CameraController();
    c.home();
    c.apply(cam);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    expect(groundPointAt(cam, 0, 1)).not.toBeNull();
    expect(groundPointAt(cam, 0, 5)).toBeNull();
  });

  it('the tracker snaps, clears on a miss, and returns copies', () => {
    const cam = top();
    const rect = { left: 0, top: 0, width: 200, height: 200 };
    const t = new PointerTracker();
    expect(t.current()).toBeNull();
    const p = t.update(cam, 120, 100, rect, { gridSize: 0.5, snap: true });
    expect(p).not.toBeNull();
    expect(((p?.x ?? 0) / 0.5) % 1).toBeCloseTo(0, 9);
    const copy = t.current();
    if (copy) copy.x = 999;
    expect(t.current()?.x).not.toBe(999);
    expect(
      t.update(cam, 120, 100, { ...rect, width: 0 }, { gridSize: 0.5, snap: true }),
    ).toBeNull();
    expect(t.current()).toBeNull();
  });
});
