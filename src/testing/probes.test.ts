import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { FOV_DEGREES, cameraController } from '../canvas/camera';
import { setViewportProbe, type ViewportInfo } from '../canvas/renderer';
import { installTestHook, screenOf } from './hook';
import { probeNames, registerProbe } from './probes';

// T29: __solid.probe(), registerProbe() and __solid.screenOf().

describe('probes', () => {
  beforeEach(() => {
    window.requestAnimationFrame = () => 0;
  });

  it("returns a registered probe's value and passes the arguments through", () => {
    const hook = installTestHook(window);
    const off = registerProbe('t29.add', (a: number, b: number) => a + b);
    try {
      expect(hook.probe('t29.add', 2, 3)).toBe(5);
      expect(probeNames()).toContain('t29.add');
    } finally {
      off();
    }
  });

  it('throws a clear error for an unknown name, and after the probe is removed', () => {
    const hook = installTestHook(window);
    expect(() => hook.probe('t29.nope')).toThrow(/unknown probe "t29\.nope"/);
    const off = registerProbe('t29.gone', () => 1);
    off();
    expect(() => hook.probe('t29.gone')).toThrow(/unknown probe "t29\.gone"/);
  });

  it('a later registration replaces the earlier one; a stale remover leaves it alone', () => {
    const hook = installTestHook(window);
    const offOld = registerProbe('t29.swap', () => 'old');
    const offNew = registerProbe('t29.swap', () => 'new');
    offOld();
    try {
      expect(hook.probe('t29.swap')).toBe('new');
    } finally {
      offNew();
    }
  });
});

describe('screenOf', () => {
  const RECT = { left: 30, top: 40, width: 800, height: 600 };
  let canvas: HTMLCanvasElement;

  beforeEach(() => {
    window.requestAnimationFrame = () => 0;
    canvas = document.createElement('canvas');
    canvas.getBoundingClientRect = () => ({
      ...RECT,
      right: 0,
      bottom: 0,
      x: 0,
      y: 0,
      toJSON() {},
    });
    document.body.appendChild(canvas);
    setViewportProbe(() => ({ aspect: RECT.width / RECT.height }) as ViewportInfo);
  });
  afterEach(() => {
    canvas.remove();
    setViewportProbe(null);
  });

  it('matches Vector3.project on the camera the renderer draws with, within 0.5 px', () => {
    const hook = installTestHook(window);
    // The renderer's camera: same fov, aspect and `controller.apply` pose.
    const drawn = new PerspectiveCamera(FOV_DEGREES, RECT.width / RECT.height, 0.05, 5000);
    drawn.up.set(0, 0, 1);
    cameraController.apply(drawn);
    drawn.updateMatrixWorld();
    drawn.updateProjectionMatrix();
    const corners = [
      { x: 0, y: 0, z: 0 },
      { x: 4, y: 0, z: 0 },
      { x: 4, y: 3, z: 2.5 },
      { x: 0, y: 3, z: 2.5 },
    ];
    let checked = 0;
    for (const c of corners) {
      const v = new Vector3(c.x, c.y, c.z).project(drawn);
      const got = hook.screenOf(c);
      if (v.z > 1) {
        expect(got).toBeNull();
        continue;
      }
      expect(got).not.toBeNull();
      expect(Math.abs(got!.x - (RECT.left + ((v.x + 1) / 2) * RECT.width))).toBeLessThan(0.5);
      expect(Math.abs(got!.y - (RECT.top + ((1 - v.y) / 2) * RECT.height))).toBeLessThan(0.5);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('is null without a canvas or a viewport, and for a point behind the camera', () => {
    const p = { x: 0, y: 0, z: 0 };
    expect(screenOf(p)).not.toBeNull();
    setViewportProbe(null);
    expect(screenOf(p)).toBeNull();
    setViewportProbe(() => ({ aspect: 4 / 3 }) as ViewportInfo);
    canvas.remove();
    expect(screenOf(p)).toBeNull();
    document.body.appendChild(canvas);
    const info = cameraController.info(p);
    const behind = {
      x: info.position.x * 2 - info.target.x,
      y: info.position.y * 2 - info.target.y,
      z: info.position.z * 2 - info.target.z,
    };
    expect(screenOf(behind)).toBeNull();
  });
});
