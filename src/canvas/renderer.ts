// The WebGL renderer (PLAN §3.6): one renderer, drawn on demand. Nothing runs while idle.
import { Color, OrthographicCamera, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { FOV_DEGREES, ORTHO_FAR, ORTHO_NEAR, type CameraController } from './camera';
import { createGrid, type GridHandle } from './grid';
import { OrbitCube, type CubeInfo } from './orbitCube';
import type { ToolEventCounts } from './pointer';

/** Background colour of the 3D viewport. The e2e smoke test reads a pixel and compares it. */
export const BACKGROUND_COLOR = 0x2b303b;

export interface FrameLoop {
  /** Asks for one frame. Many calls before the frame still give one frame. */
  invalidate(): void;
  /** Frames drawn so far. */
  frames(): number;
  dispose(): void;
}

/**
 * Draws on demand: `render` runs once per animation frame after `invalidate`, and never
 * otherwise. The scheduler is injectable so tests need no browser.
 */
export function createFrameLoop(
  render: () => void,
  schedule: (cb: () => void) => number = (cb) => requestAnimationFrame(cb),
  cancel: (id: number) => void = (id) => cancelAnimationFrame(id),
): FrameLoop {
  let pending: number | null = null;
  let count = 0;
  let disposed = false;
  const frame = () => {
    pending = null;
    if (disposed) return;
    count++;
    render();
  };
  return {
    invalidate() {
      if (disposed || pending !== null) return;
      pending = schedule(frame);
    },
    frames: () => count,
    dispose() {
      disposed = true;
      if (pending !== null) cancel(pending);
      pending = null;
    },
  };
}

/** What e2e tests read from `__solid.viewport()`. */
export interface ViewportInfo {
  frames: number;
  /** Grid size the drawn grid was built for, metres. */
  gridSize: number | null;
  toolEvents: ToolEventCounts;
  /** Viewport width over height. */
  aspect: number;
  /** The orbit cube: its box, its orientation as drawn and where its regions show (T10). */
  cube?: CubeInfo;
  /** The snapped ground point under the pointer, or null (T10: the e2e check of the snap step). */
  cursor?: { x: number; y: number } | null;
}

let probe: (() => ViewportInfo) | null = null;

export function setViewportProbe(fn: (() => ViewportInfo) | null): void {
  probe = fn;
}

export function viewportInfo(): ViewportInfo | null {
  return probe ? probe() : null;
}

/** Aspect (width over height) of the mounted viewport, or 1 when none is mounted. */
export function viewportAspect(): number {
  const a = probe?.().aspect;
  return a !== undefined && a > 0 && Number.isFinite(a) ? a : 1;
}

export class SceneRenderer {
  readonly scene = new Scene();
  /** Both cameras exist for the renderer's life; `activeCamera` is the one in use (D61). */
  readonly perspectiveCamera = new PerspectiveCamera(FOV_DEGREES, 1, 0.05, 5000);
  readonly orthoCamera = new OrthographicCamera(-1, 1, 1, -1, ORTHO_NEAR, ORTHO_FAR);
  private readonly gl: WebGLRenderer;
  private readonly loop: FrameLoop;
  private readonly observer: ResizeObserver;
  private readonly unsubscribe: () => void;
  readonly cube = new OrbitCube();
  private grid: GridHandle | null = null;
  private width = 1;
  private height = 1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly controller: CameraController,
  ) {
    // preserveDrawingBuffer lets the e2e tests read a pixel back after the last frame.
    this.gl = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.gl.setClearColor(new Color(BACKGROUND_COLOR), 1);
    this.loop = createFrameLoop(() => this.draw());
    this.unsubscribe = controller.onChange(() => this.loop.invalidate());
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
  }

  aspect(): number {
    return this.width / this.height;
  }

  /** CSS size of the canvas as last measured. */
  size(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  frames(): number {
    return this.loop.frames();
  }

  gridSize(): number | null {
    return this.grid ? this.grid.size : null;
  }

  invalidate(): void {
    this.loop.invalidate();
  }

  /** Redraws the grid for a new size. The old grid's GPU resources are freed. Bad sizes are ignored. */
  setGridSize(size: number): void {
    if (!(size > 0) || !Number.isFinite(size)) return;
    if (this.grid && this.grid.size === size) return;
    const next = createGrid(size);
    if (this.grid) {
      this.scene.remove(this.grid.object);
      this.grid.dispose();
    }
    this.grid = next;
    this.scene.add(next.object);
    this.loop.invalidate();
  }

  /** The camera the scene is drawn and picked with: the controller's projection (D61). */
  get activeCamera(): PerspectiveCamera | OrthographicCamera {
    return this.controller.projection === 'orthographic'
      ? this.orthoCamera
      : this.perspectiveCamera;
  }

  /** Brings the active camera's matrices up to date, for picking before the next frame. */
  syncCamera(): void {
    const cam = this.activeCamera;
    if (cam instanceof PerspectiveCamera) {
      const dist = this.controller.distance();
      cam.near = Math.max(0.01, dist * 0.02);
      cam.far = dist * 200 + 100;
    }
    this.controller.apply(cam, this.aspect());
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
  }

  private resize(): void {
    const w = Math.max(1, Math.floor(this.canvas.clientWidth));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight));
    this.width = w;
    this.height = h;
    this.gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.gl.setSize(w, h, false);
    this.cube.layout(w);
    this.perspectiveCamera.aspect = w / h;
    this.loop.invalidate();
  }

  private draw(): void {
    this.syncCamera();
    this.gl.render(this.scene, this.activeCamera);
    this.cube.sync(this.controller);
    this.cube.render(this.gl, this.width, this.height);
  }

  dispose(): void {
    this.unsubscribe();
    this.observer.disconnect();
    this.loop.dispose();
    if (this.grid) {
      this.scene.remove(this.grid.object);
      this.grid.dispose();
      this.grid = null;
    }
    this.cube.dispose();
    this.gl.dispose();
  }
}
