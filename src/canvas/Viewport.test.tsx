import { cleanup, render } from '@testing-library/react';
import { PerspectiveCamera } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../core/state';
import { getState, initStore } from '../core/store';
import { cameraController } from './camera';
import { pointerTracker } from './pointer';
import { registerTool, type Tool, type ToolPointerEvent } from './tools/types';
import { Viewport } from './Viewport';

// The WebGL renderer cannot run in jsdom. The stub keeps the real camera and projection maths.
vi.mock('./renderer', async (importOriginal) => {
  const real = await importOriginal<typeof import('./renderer')>();
  class StubRenderer {
    readonly camera = new PerspectiveCamera(45, 800 / 600, 0.05, 5000);
    private grid = 0;
    constructor(
      _canvas: HTMLCanvasElement,
      private readonly controller: { apply(c: PerspectiveCamera): void },
    ) {}
    syncCamera() {
      this.controller.apply(this.camera);
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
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
    dispose() {}
  }
  return { ...real, SceneRenderer: StubRenderer };
});

const W = 800;
const H = 600;

function fire(canvas: HTMLElement, type: string, x: number, y: number, button = 0) {
  const e = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    button,
    bubbles: true,
    cancelable: true,
  });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  canvas.dispatchEvent(e);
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
});
