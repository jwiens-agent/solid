// window.__solid: the test hook for unit and e2e tests (PLAN T2).
import { PerspectiveCamera, Vector3 } from 'three';
import { FOV_DEGREES, cameraController, orbitPivot, type CameraInfo } from '../canvas/camera';
import type { ScreenPoint } from '../canvas/sceneSync';
import { ghostInfo, type GhostInfo } from '../canvas/ghost';
import { viewportInfo, type ViewportInfo } from '../canvas/renderer';
import { getDrawState, previewBox } from '../canvas/tools/drawBox';
import { getDragPreview } from '../canvas/tools/select';
import type { CommandSource, RunEvent, RunResult } from '../core/command';
import { registry } from '../core/registry';
import type { AppState } from '../core/state';
import { getState } from '../core/store';
import { formatSequence } from '@solid/keymap';
import { bindings } from '../keyboard/bindings';
import { checkSurfaceInvariants } from '../model/invariants';
import { deriveSurfaces, type Surface } from '../model/surfaces';
import type { FaceKey, Vec3 } from '../model/types';
import { callProbe } from './probes';

export interface CommandInfo {
  id: string;
  name: string;
  description: string;
  category: string;
  keyContext: string;
  modes: string[];
  defaultKeys: string[];
}

export interface BindingInfo {
  command: string;
  keys: string;
  context: string;
}

/** The binding store, for tests (T8). `apply` replaces all overrides and saves them. */
export interface BindingsHook {
  apply(overrides: Record<string, string[]>): { ok: boolean };
  resetAll(): { ok: boolean };
  export(): string;
  import(json: string): { ok: boolean };
  /** Every current binding: command, formatted keys, context. */
  all(): BindingInfo[];
}

/** One timed main-thread event (T18). `kind` is the command id that ran, or drag, ghost or the event type. */
export interface PerfEvent {
  kind: string;
  ms: number;
}

/**
 * Responsiveness numbers since the last `perf({ reset: true })` (T18, R4.6): the main-thread time
 * of each pointer and key event (command, surface derivation and scene sync run synchronously
 * inside the event, so this covers them; also published as `performance.measure` entries named
 * `solid:<kind>`), and the rAF frame intervals.
 */
export interface PerfInfo {
  events: PerfEvent[];
  frames: number[];
}

export interface SolidHook {
  run(id: string, args?: unknown, source?: CommandSource): RunResult;
  state(): AppState;
  commands(): CommandInfo[];
  log(): RunEvent[];
  /** Camera pose, the orbit pivot it would use now, and whether a view animation runs (T9). */
  camera(): CameraInfo;
  /** Frames drawn, the drawn grid's size and tool event counts; null before the canvas mounts (T9). */
  viewport(): ViewportInfo | null;
  /** The keyboard binding store (T8). */
  bindings: BindingsHook;
  /** Plain-JSON surfaces of the current model and every surface invariant violation (T11, §3.13). */
  surfaces(): { surfaces: Surface[]; violations: string[] };
  /** Where a face's centre shows on the page, for real mouse clicks and pixel reads (T11). */
  screenPoint(roomId: string, face: FaceKey): ScreenPoint | null;
  /** A world point as page (client) pixels through the camera the renderer draws with, or null (T29). */
  screenOf(point: Vec3): ScreenPoint | null;
  /** Calls the probe `name` registered with `registerProbe`; an unknown name throws (T29, D66). */
  probe(name: string, ...args: unknown[]): unknown;
  /** The draw box gesture phase and whether the scene draws a preview now (T11, M1). */
  drawPreview(): { phase: string; preview: boolean };
  /** The surface drag in progress and its snapped distance in metres, or null (T13). */
  dragPreview(): { roomId: string; face: string; distance: number } | null;
  /** The paste ghost's placement now, or null outside a paste preview (T15b). */
  ghost(): GhostInfo | null;
  /** Per-event main-thread times and frame intervals; `{ reset: true }` clears them first (T18). */
  perf(opts?: { reset?: boolean }): PerfInfo;
}

declare global {
  interface Window {
    __solid?: SolidHook;
  }
}

const TIMED_EVENTS = ['pointermove', 'pointerdown', 'pointerup', 'keydown'] as const;

/** Times every pointer and key event from the window's capture phase to its bubble phase. */
function installPerf(target: Window): (opts?: { reset?: boolean }) => PerfInfo {
  let events: PerfEvent[] = [];
  let frames: number[] = [];
  let ran: string | null = null;
  let last: number | null = null;
  let started = false;
  // Nothing is recorded until the first perf() call, so a normal session never grows these.
  const measured = new Set<string>();
  registry.onRun((e) => {
    if (e.ran) ran = e.id;
  });
  const frame = (t: number) => {
    if (last !== null) frames.push(t - last);
    last = t;
    target.requestAnimationFrame(frame);
  };
  for (const type of TIMED_EVENTS) {
    let t0 = 0;
    target.addEventListener(
      type,
      () => {
        if (!started) return;
        t0 = performance.now();
        ran = null;
      },
      true,
    );
    target.addEventListener(type, () => {
      if (!started) return;
      const t1 = performance.now();
      const kind = ran ?? (getDragPreview() ? 'drag' : ghostInfo() ? 'ghost' : type);
      events.push({ kind, ms: t1 - t0 });
      try {
        performance.measure(`solid:${kind}`, { start: t0, end: t1 });
        measured.add(`solid:${kind}`);
      } catch {
        // measure is best effort; the array above is what the checks read
      }
    });
  }
  return (opts) => {
    if (!started) {
      started = true;
      target.requestAnimationFrame(frame);
    }
    if (opts?.reset) {
      events = [];
      frames = [];
      last = null;
      for (const name of measured) performance.clearMeasures(name);
      measured.clear();
    }
    return { events: [...events], frames: [...frames] };
  };
}

const mirror = new PerspectiveCamera(FOV_DEGREES, 1, 0.05, 5000);
const scratch = new Vector3();

/**
 * Projects a world point through the app camera to page pixels. The renderer's camera is the
 * controller's pose with the viewport aspect, so this builds the same pose and projection (near
 * and far do not move x or y). Null with no canvas, or for a point behind the camera.
 */
export function screenOf(p: Vec3, target: Window = window): ScreenPoint | null {
  const canvas = target.document.querySelector('canvas');
  const aspect = viewportInfo()?.aspect;
  if (!canvas || !aspect || !Number.isFinite(aspect)) return null;
  mirror.aspect = aspect;
  cameraController.apply(mirror);
  mirror.updateMatrixWorld();
  mirror.updateProjectionMatrix();
  scratch.set(p.x, p.y, p.z).project(mirror);
  if (!Number.isFinite(scratch.x) || !Number.isFinite(scratch.y) || scratch.z > 1) return null;
  const rect = canvas.getBoundingClientRect();
  return {
    x: rect.left + ((scratch.x + 1) / 2) * rect.width,
    y: rect.top + ((1 - scratch.y) / 2) * rect.height,
  };
}

/** The centre of a face (mean of its vertices) on the page, through the same path as `screenOf`. */
function screenPoint(roomId: string, face: FaceKey, target: Window): ScreenPoint | null {
  const surface = deriveSurfaces(getState().project.model).get(`${roomId}:${face}`);
  if (!surface || surface.vertices.length === 0) return null;
  const n = surface.vertices.length;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const v of surface.vertices) {
    x += v.x;
    y += v.y;
    z += v.z;
  }
  return screenOf({ x: x / n, y: y / n, z: z / n }, target);
}

export function installTestHook(target: Window = window): SolidHook {
  const log: RunEvent[] = [];
  registry.onRun((e) => log.push(e));
  const perf = installPerf(target);
  const hook: SolidHook = {
    run: (id, args, source = 'test') => registry.run(id, args, source),
    state: getState,
    commands: () =>
      registry.list().map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        category: c.category,
        keyContext: c.keyContext,
        modes: [...c.modes],
        defaultKeys: [...(c.defaultKeys ?? [])],
      })),
    log: () => [...log],
    camera: () => cameraController.info(orbitPivot(getState())),
    viewport: viewportInfo,
    surfaces: () => {
      const model = getState().project.model;
      return {
        surfaces: JSON.parse(JSON.stringify(deriveSurfaces(model).all)) as Surface[],
        violations: checkSurfaceInvariants(model),
      };
    },
    screenPoint: (roomId, face) => screenPoint(roomId, face, target),
    screenOf: (p) => screenOf(p, target),
    probe: callProbe,
    drawPreview: () => {
      const d = getDrawState();
      return { phase: d.phase, preview: previewBox(d) !== null };
    },
    dragPreview: () => {
      const d = getDragPreview();
      return d ? { roomId: d.roomId, face: d.face, distance: d.distance } : null;
    },
    ghost: ghostInfo,
    perf,
    bindings: {
      apply: (o) => bindings.apply(o),
      resetAll: () => bindings.resetAll(),
      export: () => bindings.export(),
      import: (json) => bindings.import(json),
      all: () =>
        bindings.bindings().map((b) => ({
          command: b.command,
          keys: formatSequence(b.keys),
          context: b.context ?? 'global',
        })),
    },
  };
  target.__solid = hook;
  return hook;
}
