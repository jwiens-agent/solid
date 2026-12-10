import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CameraController, FOV_DEGREES } from './camera';
import { snapPoint } from './grid';
import {
  DRAG_THRESHOLD_PX,
  PointerRouter,
  PointerTracker,
  createGroundResolver,
  groundPointAt,
  viewportNdc,
  zoomAnchor,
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

describe('press ownership (D2)', () => {
  function twoTools(replay: boolean) {
    const next: Tool = { id: 'select', pointerUp: vi.fn(), click: vi.fn(), cancel: vi.fn() };
    let active: Tool;
    const first: Tool = {
      id: 'drawBox',
      pointerDown: vi.fn(() => {
        active = next;
      }),
      pointerUp: vi.fn(),
      click: vi.fn(),
      cancel: vi.fn(),
    };
    active = first;
    const gesture = replay ? (i: PointerInput) => (i.shiftKey ? 'pan' : null) : () => null;
    const router = new PointerRouter({
      controller: new CameraController(),
      gestureFor: gesture,
      pivot: () => ({ x: 0, y: 0, z: 0 }),
      zoomAnchor: () => ({ x: 0, y: 0, z: 0 }),
      viewportHeight: () => 600,
      tool: () => active,
      toolsEnabled: () => true,
      ground: () => ({ x: 1, y: 2 }),
    });
    return { router, first, next };
  }

  it('the up and click go to the tool that got the down, not to the new active tool', () => {
    const { router, first, next } = twoTools(false);
    router.pointerDown(input());
    router.pointerUp(input());
    expect(first.pointerUp).toHaveBeenCalledTimes(1);
    expect(first.click).toHaveBeenCalledTimes(1);
    expect(next.pointerUp).not.toHaveBeenCalled();
    expect(next.click).not.toHaveBeenCalled();
  });

  it('the same holds for a pending press replayed on release', () => {
    const { router, first, next } = twoTools(true);
    router.pointerDown(input({ shiftKey: true }));
    router.pointerUp(input({ shiftKey: true }));
    expect(first.pointerUp).toHaveBeenCalledTimes(1);
    expect(first.click).toHaveBeenCalledTimes(1);
    expect(next.pointerUp).not.toHaveBeenCalled();
    expect(next.click).not.toHaveBeenCalled();
  });

  it('a cancel goes to the tool that got the down', () => {
    const { router, first, next } = twoTools(false);
    router.pointerDown(input());
    router.cancel();
    expect(first.cancel).toHaveBeenCalledTimes(1);
    expect(next.cancel).not.toHaveBeenCalled();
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
    const t = new PointerTracker();
    expect(t.current()).toBeNull();
    t.bind(
      createGroundResolver({
        sync: () => undefined,
        camera: cam,
        size: () => ({ width: 200, height: 200 }),
        settings: () => ({ gridSize: 0.5, snap: true }),
      }),
    );
    t.move(120, 100);
    const p = t.current();
    expect(p).not.toBeNull();
    expect(((p?.x ?? 0) / 0.5) % 1).toBeCloseTo(0, 9);
    if (p) p.x = 999;
    expect(t.current()?.x).not.toBe(999);
    t.bind(null);
    expect(t.current()).toBeNull();
    t.bind(() => null);
    expect(t.current()).toBeNull();
    t.clear();
    expect(t.current()).toBeNull();
  });
});

describe('one snapped ground point for tool events and the tracker', () => {
  const SIZE = { width: 800, height: 600 };
  const PX = { x: 437, y: 352 };

  function rig(settings: { gridSize: number; snap: boolean }) {
    const controller = new CameraController();
    const camera = new PerspectiveCamera(FOV_DEGREES, SIZE.width / SIZE.height, 0.05, 5000);
    const sync = () => {
      controller.apply(camera);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
    };
    const ground = createGroundResolver({
      sync,
      camera,
      size: () => SIZE,
      settings: () => settings,
    });
    const tracker = new PointerTracker();
    tracker.bind(ground);
    const seen: Array<{ kind: string; ground: { x: number; y: number } | null }> = [];
    const record = (kind: string) => (e: { ground: { x: number; y: number } | null }) =>
      seen.push({ kind, ground: e.ground });
    const tool: Tool = {
      id: 'select',
      pointerDown: record('down'),
      pointerMove: record('move'),
      pointerUp: record('up'),
      click: record('click'),
      cancel: vi.fn(),
    };
    const router = new PointerRouter({
      controller,
      gestureFor: (i) => (i.button === 1 ? 'pan' : null),
      pivot: () => ({ x: 0, y: 0, z: 0 }),
      zoomAnchor: (x, y) => {
        sync();
        const n = viewportNdc(x, y, SIZE);
        return zoomAnchor(camera, controller, n.x, n.y);
      },
      viewportHeight: () => SIZE.height,
      tool: () => tool,
      toolsEnabled: () => true,
      ground,
    });
    /** The unsnapped ground point under a pixel, by the same maths, for comparison. */
    const raw = (x: number, y: number) => {
      sync();
      const n = viewportNdc(x, y, SIZE);
      return groundPointAt(camera, n.x, n.y);
    };
    return { controller, tracker, router, seen, raw, ground };
  }
  const onGrid = (v: number, size: number) => Math.abs(v / size - Math.round(v / size)) < 1e-9;

  it('(a) snap on: the click ground equals the tracked point and lies on the grid', () => {
    const r = rig({ gridSize: 1, snap: true });
    r.tracker.move(PX.x, PX.y);
    r.router.pointerDown(input({ ...PX }));
    r.router.pointerUp(input({ ...PX }));
    const click = r.seen.find((e) => e.kind === 'click');
    expect(click?.ground).not.toBeNull();
    expect(click?.ground).toEqual(r.tracker.current());
    expect(onGrid(click!.ground!.x, 1)).toBe(true);
    expect(onGrid(click!.ground!.y, 1)).toBe(true);
    // The raw hit is not on the grid, so this fails if the router skips snapping.
    const hit = r.raw(PX.x, PX.y)!;
    expect(onGrid(hit.x, 1) && onGrid(hit.y, 1)).toBe(false);
  });

  it('(b) snap off: the point is the raw hit, off the grid, in both places', () => {
    const r = rig({ gridSize: 1, snap: false });
    r.tracker.move(PX.x, PX.y);
    r.router.pointerDown(input({ ...PX }));
    r.router.pointerUp(input({ ...PX }));
    const click = r.seen.find((e) => e.kind === 'click')!;
    const hit = r.raw(PX.x, PX.y)!;
    expect(click.ground!.x).toBeCloseTo(hit.x, 9);
    expect(click.ground!.y).toBeCloseTo(hit.y, 9);
    expect(r.tracker.current()).toEqual(click.ground);
    expect(onGrid(click.ground!.x, 1) && onGrid(click.ground!.y, 1)).toBe(false);
  });

  it('(c) a stationary cursor is reprojected after a pan, a wheel zoom and a grid change', () => {
    const settings = { gridSize: 1, snap: true };
    const r = rig(settings);
    r.tracker.move(PX.x, PX.y);
    const fresh = () => {
      const hit = r.raw(PX.x, PX.y)!;
      return snapPoint(hit, settings);
    };
    const p0 = r.tracker.current();
    expect(p0).toEqual(fresh());

    // Pan: a middle-button drag, no pointermove on the tracker.
    r.router.pointerDown(input({ button: 1, x: 100, y: 100 }));
    r.router.pointerMove(input({ button: 1, x: 220, y: 160 }));
    r.router.pointerUp(input({ button: 1, x: 220, y: 160 }));
    const p1 = r.tracker.current();
    expect(p1).toEqual(fresh());
    expect(p1).not.toEqual(p0);

    // Wheel zoom toward the cursor.
    r.router.wheel({ deltaY: -250, deltaMode: 0, x: 100, y: 500 });
    const p2 = r.tracker.current();
    expect(p2).toEqual(fresh());
    expect(p2).not.toEqual(p1);

    // Grid change (grid.setSize writes the setting): the same cursor snaps to the new grid.
    settings.gridSize = 0.25;
    const p3 = r.tracker.current();
    expect(p3).toEqual(fresh());
    expect(onGrid(p3!.x, 0.25) && onGrid(p3!.y, 0.25)).toBe(true);
    expect(p3).not.toEqual(p2);

    // Snap toggled off: the raw point.
    settings.snap = false;
    const raw = r.raw(PX.x, PX.y)!;
    expect(r.tracker.current()?.x).toBeCloseTo(raw.x, 9);
  });

  it('the zoom anchor stays unsnapped', () => {
    const r = rig({ gridSize: 5, snap: true });
    const before = r.controller.position.clone();
    r.router.wheel({ deltaY: -100, deltaMode: 0, x: PX.x, y: PX.y });
    // A raw-anchored zoom moves the camera along the line to the raw hit, not to a 5 m grid point.
    const hit = r.raw(PX.x, PX.y)!;
    const scale =
      before.distanceTo(r.controller.position) / before.distanceTo(new Vector3(hit.x, hit.y, 0));
    const expected = before
      .clone()
      .sub(new Vector3(hit.x, hit.y, 0))
      .multiplyScalar(1 - scale)
      .add(new Vector3(hit.x, hit.y, 0));
    expect(r.controller.position.distanceTo(expected)).toBeLessThan(1e-6);
  });
});

describe('press ownership: moves (D36 n1)', () => {
  function swap() {
    const mk = (id: 'select' | 'drawBox'): Tool => ({
      id,
      pointerDown: vi.fn(),
      pointerMove: vi.fn(),
      pointerUp: vi.fn(),
      click: vi.fn(),
      cancel: vi.fn(),
    });
    const first = mk('select');
    const second = mk('drawBox');
    let active = first;
    const router = new PointerRouter({
      controller: new CameraController(),
      gestureFor: () => null,
      pivot: () => ({ x: 0, y: 0, z: 0 }),
      zoomAnchor: () => ({ x: 0, y: 0, z: 0 }),
      viewportHeight: () => 600,
      tool: () => active,
      toolsEnabled: () => true,
      ground: () => ({ x: 1, y: 2 }),
    });
    return { router, first, second, use: (t: Tool) => (active = t) };
  }

  it('after the active tool changes, the press sends its moves, up and click to the owner only', () => {
    const { router, first, second, use } = swap();
    router.pointerDown(input());
    router.pointerMove(input({ x: 101 }));
    use(second);
    router.pointerMove(input({ x: 102 }));
    router.pointerMove(input({ x: 150 }));
    router.pointerUp(input({ x: 150 }));
    expect(first.pointerMove).toHaveBeenCalledTimes(3);
    expect(first.pointerUp).toHaveBeenCalledTimes(1);
    expect(second.pointerMove).not.toHaveBeenCalled();
    expect(second.pointerUp).not.toHaveBeenCalled();
    expect(second.click).not.toHaveBeenCalled();
    // The tool that got the click is the owner too: a still press clicks the owner.
    router.pointerDown(input());
    use(first);
    router.pointerUp(input());
    expect(second.click).toHaveBeenCalledTimes(1);
    expect(first.pointerUp).toHaveBeenCalledTimes(1); // still only the first press's release
    expect(first.click).not.toHaveBeenCalled();
  });

  it('moves with no button down go to the active tool', () => {
    const { router, first, second, use } = swap();
    router.pointerMove(input({ x: 5 }));
    expect(first.pointerMove).toHaveBeenCalledTimes(1);
    use(second);
    router.pointerMove(input({ x: 6 }));
    expect(second.pointerMove).toHaveBeenCalledTimes(1);
    expect(first.pointerMove).toHaveBeenCalledTimes(1);
  });

  it('a press that no tool got gives no moves to a tool that appears later', () => {
    const tool: Tool = { id: 'select', pointerMove: vi.fn() };
    let enabled = false;
    const router = new PointerRouter({
      controller: new CameraController(),
      gestureFor: () => null,
      pivot: () => ({ x: 0, y: 0, z: 0 }),
      zoomAnchor: () => ({ x: 0, y: 0, z: 0 }),
      viewportHeight: () => 600,
      tool: () => tool,
      toolsEnabled: () => enabled,
      ground: () => null,
    });
    router.pointerDown(input());
    enabled = true;
    router.pointerMove(input({ x: 120 }));
    expect(tool.pointerMove).not.toHaveBeenCalled();
  });
});
