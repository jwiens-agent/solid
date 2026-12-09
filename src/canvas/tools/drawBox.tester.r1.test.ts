import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerAll } from '../../core/registerAll';
import { registry } from '../../core/registry';
import { createInitialState } from '../../core/state';
import { getState, initStore } from '../../core/store';
import * as history from '../../core/history';
import { createRoom } from '../../model/room';
import { PointerRouter, type PointerInput, type RouterDeps } from '../pointer';
import { CameraController } from '../camera';
import type { Tool } from './types';
import { defaultHeight, getDrawState, pickTopElevation } from './drawBox';

registerAll();
beforeEach(() => {
  initStore(createInitialState());
  history.clear();
});

const room = (id: string, x: number, y: number, w: number, d: number, base: number, h: number) =>
  createRoom({ id, name: id, x, y, width: w, depth: d, base, height: h });
const down = (x: number, y: number) => ({
  origin: { x, y, z: 30 },
  dir: { x: 0, y: 0, z: -1 },
});

describe('tester r1: SI default height and tool-change reset', () => {
  it('default height is 3.05 m in SI and 10 ft in IP', () => {
    const s = getState();
    expect(defaultHeight()).toBeCloseTo(3.048, 6);
    initStore({
      ...s,
      project: { ...s.project, settings: { ...s.project.settings, units: 'SI' } },
    });
    expect(defaultHeight()).toBe(3.05);
  });

  it('tool.select after one corner resets, and a gesture through drawBox again starts clean', () => {
    registry.run('room.drawBox', undefined);
    expect(getState().tool).toBe('drawBox');
    registry.run('tool.select', undefined);
    expect(getState().tool).toBe('select');
    expect(getDrawState().phase).toBe('idle');
    expect(getDrawState().a).toBeNull();
  });
});

describe('tester r1: pickTopElevation occlusion', () => {
  const low = room('L', 0, 0, 6, 6, 0, 3);
  it('oblique ray hitting a tall neighbour wall first gives ground', () => {
    const tall = room('T', 6, 0, 4, 6, 0, 10);
    // From above-right, heading down-left onto low roof: passes through tall's wall x=6.
    const ray = { origin: { x: 12, y: 3, z: 8 }, dir: { x: -1, y: 0, z: -0.5 } };
    expect(pickTopElevation([low, tall], ray)).toBeNull();
    expect(pickTopElevation([low], ray)).toBe(3);
  });
  it('vertical press on the tall roof gives its own top, not the lower one', () => {
    const tall = room('T', 0, 0, 3, 3, 0, 10);
    expect(pickTopElevation([low, tall], down(1, 1))).toBe(10);
    expect(pickTopElevation([low, tall], down(5, 5))).toBe(3);
  });
  it('inclusive edge of a roof stacks; just outside is ground; empty list is ground', () => {
    expect(pickTopElevation([low], down(6, 6))).toBe(3);
    expect(pickTopElevation([low], down(0, 0))).toBe(3);
    expect(pickTopElevation([low], down(6.001, 3))).toBeNull();
    expect(pickTopElevation([], down(1, 1))).toBeNull();
  });
  it('a ray from below the roof (upward) never gives a top', () => {
    const ray = { origin: { x: 1, y: 1, z: -5 }, dir: { x: 0, y: 0, z: 1 } };
    expect(pickTopElevation([low], ray)).toBeNull();
  });
});

describe('tester r1: PointerRouter press ownership', () => {
  const inp = (over: Partial<PointerInput> = {}): PointerInput => ({
    pointerId: 1,
    button: 0,
    x: 10,
    y: 10,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ...over,
  });
  function rig(gesture: (i: PointerInput) => string | null) {
    const mk = (id: string): Tool => ({
      id: id as Tool['id'],
      pointerDown: vi.fn(),
      pointerUp: vi.fn(),
      click: vi.fn(),
      cancel: vi.fn(),
    });
    const a = mk('drawBox');
    const b = mk('select');
    let cur = a;
    a.pointerDown = vi.fn(() => {
      cur = b;
    });
    const deps: RouterDeps = {
      controller: new CameraController(),
      gestureFor: gesture,
      pivot: () => ({ x: 0, y: 0, z: 0 }),
      zoomAnchor: () => ({ x: 0, y: 0, z: 0 }),
      viewportHeight: () => 600,
      tool: () => cur,
      toolsEnabled: () => true,
      ground: () => ({ x: 1, y: 2 }),
    };
    return { router: new PointerRouter(deps), a, b };
  }
  it('plain press: up and click go to the owner, not the new tool', () => {
    const { router, a, b } = rig(() => null);
    router.pointerDown(inp());
    router.pointerUp(inp());
    expect(a.pointerUp).toHaveBeenCalledTimes(1);
    expect(a.click).toHaveBeenCalledTimes(1);
    expect(b.pointerUp).not.toHaveBeenCalled();
    expect(b.click).not.toHaveBeenCalled();
  });
  it('cancel goes to the owner', () => {
    const { router, a, b } = rig(() => null);
    router.pointerDown(inp());
    router.cancel();
    expect(a.cancel).toHaveBeenCalledTimes(1);
    expect(b.cancel).not.toHaveBeenCalled();
  });
  it('pending-replay path (left gesture bound): replayed down switches tool; up/click stay with owner', () => {
    const { router, a, b } = rig((i) => (i.shiftKey ? 'pan' : null));
    router.pointerDown(inp({ shiftKey: true }));
    router.pointerUp(inp({ shiftKey: true }));
    expect(a.pointerDown).toHaveBeenCalledTimes(1);
    expect(a.pointerUp).toHaveBeenCalledTimes(1);
    expect(a.click).toHaveBeenCalledTimes(1);
    expect(b.pointerUp).not.toHaveBeenCalled();
    expect(b.click).not.toHaveBeenCalled();
  });
  it('the next press goes to the new active tool', () => {
    const { router, b } = rig(() => null);
    router.pointerDown(inp());
    router.pointerUp(inp());
    router.pointerDown(inp());
    expect(b.pointerDown).toHaveBeenCalledTimes(1);
  });
});
