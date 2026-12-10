import { describe, expect, it, vi } from 'vitest';
import { CameraController } from './camera';
import { PointerRouter, type PointerInput, type RouterDeps } from './pointer';
import type { Tool } from './tools/types';

// T15b, D36 n2: a paste preview starting during a press cancels the press.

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

function setup(gesture: (i: PointerInput) => string | null = () => null) {
  let enabled = true;
  const tool: Tool = {
    id: 'select',
    pointerDown: vi.fn(),
    pointerMove: vi.fn(),
    pointerUp: vi.fn(),
    click: vi.fn(),
    cancel: vi.fn(),
  };
  const preview = { move: vi.fn(), click: vi.fn() };
  const controller = new CameraController();
  const router = new PointerRouter({
    controller,
    gestureFor: gesture,
    pivot: () => ({ x: 0, y: 0, z: 0 }),
    zoomAnchor: () => ({ x: 0, y: 0, z: 0 }),
    viewportHeight: () => 600,
    tool: () => tool,
    toolsEnabled: () => enabled,
    ground: () => ({ x: 1, y: 2 }),
    preview,
  } satisfies RouterDeps);
  return {
    router,
    tool,
    preview,
    controller,
    setEnabled: (v: boolean) => {
      enabled = v;
    },
  };
}

describe('tools turn off during an owned press (D36 n2)', () => {
  it('the owner gets exactly one cancel and no more moves, up or click', () => {
    const { router, tool, setEnabled } = setup();
    router.pointerDown(input());
    router.pointerMove(input({ x: 140 }));
    expect(tool.pointerMove).toHaveBeenCalledTimes(1);
    setEnabled(false);
    router.toolsTurnedOff();
    expect(tool.cancel).toHaveBeenCalledTimes(1);
    router.pointerMove(input({ x: 160 }));
    router.pointerUp(input({ x: 160 }));
    expect(tool.cancel).toHaveBeenCalledTimes(1);
    expect(tool.pointerMove).toHaveBeenCalledTimes(1);
    expect(tool.pointerUp).not.toHaveBeenCalled();
    expect(tool.click).not.toHaveBeenCalled();
    expect(router.isBusy()).toBe(false);
  });

  it('is also cancelled once when the router only notices on the next event', () => {
    const { router, tool, setEnabled } = setup();
    router.pointerDown(input());
    setEnabled(false);
    router.pointerMove(input({ x: 150 }));
    router.pointerUp(input({ x: 150 }));
    expect(tool.cancel).toHaveBeenCalledTimes(1);
    expect(tool.pointerUp).not.toHaveBeenCalled();
    expect(tool.click).not.toHaveBeenCalled();
  });

  it('a camera gesture keeps running and its tool is not cancelled by it', () => {
    const { router, controller, tool, setEnabled } = setup((i) => (i.button === 1 ? 'pan' : null));
    router.pointerDown(input({ button: 1 }));
    router.pointerMove(input({ button: 1, x: 101 }));
    const t0 = controller.target.clone();
    setEnabled(false);
    router.toolsTurnedOff();
    router.pointerMove(input({ button: 1, x: 160 }));
    expect(controller.target.distanceTo(t0)).toBeGreaterThan(0);
    expect(router.isBusy()).toBe(true);
    router.pointerUp(input({ button: 1, x: 160 }));
    expect(tool.pointerUp).not.toHaveBeenCalled();
  });

  it('a waiting draw box (no press) is cancelled once', () => {
    const { router, tool, setEnabled } = setup();
    setEnabled(false);
    router.toolsTurnedOff();
    expect(tool.cancel).toHaveBeenCalledTimes(1);
  });
});

describe('presses during a preview', () => {
  it('moves go to the preview, never to the tool', () => {
    const { router, tool, preview, setEnabled } = setup();
    setEnabled(false);
    router.pointerMove(input({ x: 120 }));
    expect(preview.move).toHaveBeenCalledTimes(1);
    expect(tool.pointerMove).not.toHaveBeenCalled();
  });

  it('a plain left click confirms; a drag or a modified click does not', () => {
    const { router, tool, preview, setEnabled } = setup();
    setEnabled(false);
    router.pointerDown(input());
    router.pointerUp(input());
    expect(preview.click).toHaveBeenCalledTimes(1);
    router.pointerDown(input());
    router.pointerMove(input({ x: 200 }));
    router.pointerUp(input({ x: 200 }));
    router.pointerDown(input({ shiftKey: true }));
    router.pointerUp(input({ shiftKey: true }));
    expect(preview.click).toHaveBeenCalledTimes(1);
    expect(tool.pointerDown).not.toHaveBeenCalled();
    expect(tool.click).not.toHaveBeenCalled();
  });
});
