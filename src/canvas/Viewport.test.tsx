import { cleanup, render } from '@testing-library/react';
import { OrthographicCamera, PerspectiveCamera, Scene, Vector3, type Camera } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registry } from '../core/registry';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import { cameraController } from './camera';
import { OrbitCube } from './orbitCube';
import { pointerTracker } from './pointer';
import { registerTool, type Tool, type ToolPointerEvent } from './tools/types';
import '../features/view/commands';
import { Viewport } from './Viewport';

// The WebGL renderer cannot run in jsdom. The stub keeps the real camera and projection maths.
vi.mock('./renderer', async (importOriginal) => {
  const real = await importOriginal<typeof import('./renderer')>();
  class StubRenderer {
    readonly perspectiveCamera = new PerspectiveCamera(45, 800 / 600, 0.05, 5000);
    readonly orthoCamera = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
    readonly scene = new Scene();
    readonly cube = new OrbitCube();
    private grid = 0;
    constructor(
      _canvas: HTMLCanvasElement,
      private readonly controller: {
        projection: string;
        apply(c: Camera, aspect?: number): void;
      },
    ) {
      this.cube.layout(800);
    }
    get activeCamera() {
      return this.controller.projection === 'orthographic'
        ? this.orthoCamera
        : this.perspectiveCamera;
    }
    syncCamera() {
      this.controller.apply(this.activeCamera, 800 / 600);
      this.activeCamera.updateMatrixWorld();
      this.activeCamera.updateProjectionMatrix();
    }
    setGridSize(n: number) {
      this.grid = n;
    }
    gridSize() {
      return this.grid;
    }
    frames() {
      return 0;
    }
    aspect() {
      return 800 / 600;
    }
    invalidate() {}
    dispose() {}
  }
  return { ...real, SceneRenderer: StubRenderer };
});

const W = 800;
const H = 600;

function fire(
  canvas: HTMLElement,
  type: string,
  x: number,
  y: number,
  button = 0,
  mods: { shiftKey?: boolean } = {},
) {
  const e = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    button,
    ...mods,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  canvas.dispatchEvent(e);
  return e.defaultPrevented;
}

describe('Viewport pointer wiring', () => {
  let down: ToolPointerEvent[];
  let up: ToolPointerEvent[];
  let click: ToolPointerEvent[];
  let atClick: unknown[];

  beforeEach(() => {
    down = [];
    up = [];
    click = [];
    atClick = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: W,
      bottom: H,
      width: W,
      height: H,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => W,
    });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => H,
    });
    const s = createInitialState();
    initStore({ ...s, project: { ...s.project, settings: { ...s.project.settings, snap: true } } });
    cameraController.home();
    pointerTracker.clear();
    const tool: Tool = {
      id: 'select',
      pointerDown: (e) => down.push(e),
      pointerUp: (e) => up.push(e),
      click: (e) => {
        click.push(e);
        atClick.push(pointerTracker.current());
      },
    };
    registerTool(tool);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>).clientWidth;
    delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>).clientHeight;
  });

  it('a press and release with no preceding move: tool ground equals the tracker, on the grid', () => {
    const { getByTestId } = render(<Viewport />);
    const canvas = getByTestId('viewport');
    expect(pointerTracker.current()).toBeNull();
    fire(canvas, 'pointerdown', 437, 263);
    fire(canvas, 'pointerup', 437, 263);
    expect(click).toHaveLength(1);
    const ground = click[0]!.ground;
    expect(ground).not.toBeNull();
    expect(down[0]!.ground).toEqual(ground);
    expect(up[0]!.ground).toEqual(ground);
    expect(pointerTracker.current()).toEqual(ground);
    expect(atClick[0]).toEqual(ground);
    const size = getState().project.settings.gridSize;
    expect(Math.abs(Math.round(ground!.x / size) * size - ground!.x)).toBeLessThan(1e-9);
    expect(Math.abs(Math.round(ground!.y / size) * size - ground!.y)).toBeLessThan(1e-9);
  });

  it('a captured drag that ends outside the canvas leaves the tracker null', () => {
    const { getByTestId } = render(<Viewport />);
    const canvas = getByTestId('viewport');
    fire(canvas, 'pointerdown', 400, 300);
    expect(pointerTracker.current()).not.toBeNull();
    fire(canvas, 'pointermove', 900, 300);
    expect(pointerTracker.current()).toBeNull();
    fire(canvas, 'pointerup', 900, 300);
    expect(pointerTracker.current()).toBeNull();
    expect(up).toHaveLength(1);
  });

  it('a move back inside the canvas tracks again', () => {
    const { getByTestId } = render(<Viewport />);
    const canvas = getByTestId('viewport');
    fire(canvas, 'pointermove', 900, 300);
    expect(pointerTracker.current()).toBeNull();
    fire(canvas, 'pointermove', 400, 300);
    expect(pointerTracker.current()).not.toBeNull();
  });

  it('a press on the orbit cube runs view.setOrientation and never reaches the tool (R4.2)', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const runs: unknown[] = [];
    const off = registry.onRun((e) => runs.push(e));
    const probe = new OrbitCube();
    probe.layout(W);
    probe.sync(cameraController);
    const top = probe.regionPoint([0, 0, 1]);
    expect(top).not.toBeNull();
    const { getByTestId } = render(<Viewport />);
    const canvas = getByTestId('viewport');
    fire(canvas, 'pointerdown', top!.x, top!.y);
    fire(canvas, 'pointerup', top!.x, top!.y);
    off();
    vi.unstubAllGlobals();
    expect(runs).toMatchObject([
      { id: 'view.setOrientation', source: 'mouse', ran: true, args: { direction: { z: -1 } } },
    ]);
    expect(down).toHaveLength(0);
    expect(click).toHaveLength(0);
    const dir = cameraController.direction(new Vector3());
    expect(dir.z).toBeCloseTo(-1, 9);
  });

  it('a press on the canvas away from the cube still goes to the tool', () => {
    const { getByTestId } = render(<Viewport />);
    fire(getByTestId('viewport'), 'pointerdown', 100, 400);
    expect(down).toHaveLength(1);
  });

  describe('the orbit cube box', () => {
    const runsOf = () => {
      const runs: { id: string; ran: boolean }[] = [];
      const off = registry.onRun((e) => runs.push(e));
      return { runs, off };
    };
    const box = () => {
      const probe = new OrbitCube();
      probe.layout(W);
      probe.sync(cameraController);
      return probe.rect();
    };

    it('a left press that misses the cube (an empty corner of the box) goes to the tool', () => {
      const { runs, off } = runsOf();
      const r = box();
      const { getByTestId } = render(<Viewport />);
      fire(getByTestId('viewport'), 'pointerdown', r.x + 1, r.y + 1);
      off();
      expect(runs.filter((e) => e.id === 'view.setOrientation')).toHaveLength(0);
      expect(down).toHaveLength(1);
    });

    it('a Shift+middle press in an empty corner still orbits the camera', () => {
      const r = box();
      const { getByTestId } = render(<Viewport />);
      const canvas = getByTestId('viewport');
      const before = cameraController.direction(new Vector3());
      const x = r.x + 1;
      const y = r.y + 1;
      const prevented = fire(canvas, 'pointerdown', x, y, 1, { shiftKey: true });
      expect(prevented).toBe(true); // the router claimed the press
      fire(canvas, 'pointermove', x - 60, y + 40, 1, { shiftKey: true });
      fire(canvas, 'pointerup', x - 60, y + 40, 1, { shiftKey: true });
      expect(down).toHaveLength(0);
      expect(cameraController.direction(new Vector3()).angleTo(before)).toBeGreaterThan(0.01);
    });

    it('only a left press on a region runs view.setOrientation; other buttons on it are consumed', () => {
      const probe = new OrbitCube();
      probe.layout(W);
      probe.sync(cameraController);
      const top = probe.regionPoint([0, 0, 1])!;
      const { runs, off } = runsOf();
      const { getByTestId } = render(<Viewport />);
      const canvas = getByTestId('viewport');
      expect(fire(canvas, 'pointerdown', top.x, top.y, 2)).toBe(true);
      expect(fire(canvas, 'pointerdown', top.x, top.y, 1)).toBe(true);
      expect(runs.filter((e) => e.id === 'view.setOrientation')).toHaveLength(0);
      fire(canvas, 'pointerdown', top.x, top.y, 0);
      off();
      expect(runs.filter((e) => e.id === 'view.setOrientation')).toHaveLength(1);
      expect(down).toHaveLength(0);
    });
  });

  it('a press blurs a focused element outside the viewport, and keeps one inside it (D47)', () => {
    const outside = document.createElement('input');
    document.body.appendChild(outside);
    const { getByTestId } = render(<Viewport />);
    const canvas = getByTestId('viewport');
    outside.focus();
    expect(document.activeElement).toBe(outside);
    fire(canvas, 'pointerdown', 100, 400);
    expect(document.activeElement).toBe(document.body);
    // A control inside the viewport's container (the height prompt) keeps its focus.
    const inside = document.createElement('input');
    canvas.parentElement!.appendChild(inside);
    inside.focus();
    fire(canvas, 'pointerdown', 100, 400);
    expect(document.activeElement).toBe(inside);
    outside.remove();
  });

  it('a release at a different spot with no move in between tracks the release point (T9)', () => {
    const { getByTestId } = render(<Viewport />);
    const canvas = getByTestId('viewport');
    fire(canvas, 'pointerdown', 100, 400);
    const atDown = pointerTracker.current();
    fire(canvas, 'pointerup', 300, 500);
    // The tool saw the release ground; the tracker agrees with it. Without track() in onUp
    // the tracker would still hold the press point.
    expect(up).toHaveLength(1);
    expect(up[0]!.ground).not.toEqual(atDown);
    expect(pointerTracker.current()).toEqual(up[0]!.ground);
  });
});
