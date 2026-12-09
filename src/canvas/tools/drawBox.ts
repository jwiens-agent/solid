// The draw box tool (PLAN §3.6, R5.1). Two corners on the work plane, then a height. The work
// plane is the ground, or the top face under the first press, so drawing on a roof stacks a room
// (A2). The tool keeps its gesture in a small observable of its own, not in the store; only the
// confirm writes, through `room.drawBox`. Esc abandons the gesture and adds no undo step.
import { PerspectiveCamera, Vector3 } from 'three';
import type { GroundPoint } from '../../core/command';
import { registry } from '../../core/registry';
import { getState, subscribe } from '../../core/store';
import { DRAG_THRESHOLD_PX, groundPointAt, viewportNdc, type GroundSource } from '../pointer';
import { snapPoint } from '../grid';

import { FOOT, formatLength, parseLength } from '../../model/units';
import { round6 } from '../../model/geometry';
import type { Room } from '../../model/types';
import { registerTool, type Tool, type ToolPointerEvent } from './types';

export type DrawPhase = 'idle' | 'down' | 'second' | 'height';

export interface DrawState {
  phase: DrawPhase;
  /** Elevation of the work plane, metres. */
  base: number;
  /** The first corner, on the work plane. */
  a: GroundPoint | null;
  /** The second corner, or the cursor while the second corner is not placed. */
  b: GroundPoint | null;
  heightText: string;
  /** Why the typed height was refused. */
  error: string | null;
  /** Where the prompt shows: the last pointer position, CSS pixels from the viewport corner. */
  at: { x: number; y: number } | null;
}

const IDLE: DrawState = {
  phase: 'idle',
  base: 0,
  a: null,
  b: null,
  heightText: '',
  error: null,
  at: null,
};

let state: DrawState = IDLE;
const listeners = new Set<() => void>();
let downXY: { x: number; y: number } | null = null;

export function getDrawState(): DrawState {
  return state;
}

export function subscribeDraw(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function set(patch: Partial<DrawState>): void {
  state = { ...state, ...patch };
  for (const l of [...listeners]) l();
}

export function resetDraw(): void {
  downXY = null;
  if (state === IDLE) return;
  state = IDLE;
  for (const l of [...listeners]) l();
}

/** The default room height in the project's units: 10 ft or 3.05 m. */
export function defaultHeight(): number {
  return getState().project.settings.units === 'IP' ? 10 * FOOT : 3.05;
}

function unitSystem(): 'ip' | 'si' {
  return getState().project.settings.units === 'IP' ? 'ip' : 'si';
}

export function defaultHeightText(): string {
  return formatLength(defaultHeight(), unitSystem());
}

export type HeightResult = { ok: true; metres: number } | { ok: false; error: string };

/** Reads the typed height in the project's units; it must be above zero. */
export function parseHeight(text: string): HeightResult {
  const r = parseLength(text, unitSystem());
  if (!r.ok) return r;
  if (!(r.metres > 0)) return { ok: false, error: 'The height must be above zero.' };
  return r;
}

export interface Ray {
  origin: { x: number; y: number; z: number };
  dir: { x: number; y: number; z: number };
}

/** What the tool needs from the viewport. Unit tests run without one. */
export interface DrawBoxHost {
  /** The snapped point under a viewport position on the horizontal plane at elevation z. */
  groundAt(x: number, y: number, z: number): GroundPoint | null;
  rayAt(x: number, y: number): Ray | null;
}

let host: DrawBoxHost | null = null;

export function bindDrawBoxHost(next: DrawBoxHost | null): void {
  host = next;
}

const scratchNear = new Vector3();

/** The host for a viewport's camera, built from the same source as the ground resolver. */
export function createDrawBoxHost(src: GroundSource): DrawBoxHost {
  const ndc = (x: number, y: number) => viewportNdc(x, y, src.size());
  return {
    groundAt(x, y, z) {
      src.sync();
      const p = ndc(x, y);
      const hit = groundPointAt(src.camera as PerspectiveCamera, p.x, p.y, z);
      return hit ? snapPoint(hit, src.settings()) : null;
    },
    rayAt(x, y) {
      src.sync();
      const p = ndc(x, y);
      scratchNear.set(p.x, p.y, 0.5).unproject(src.camera);
      const o = src.camera.position;
      return {
        origin: { x: o.x, y: o.y, z: o.z },
        dir: { x: scratchNear.x - o.x, y: scratchNear.y - o.y, z: scratchNear.z - o.z },
      };
    },
  };
}

/**
 * The elevation of the top face a press lands on, or null for the ground. The nearest hit
 * among all six faces of every room box decides: a top face gives its elevation, a wall (or
 * nothing) gives the ground, so a taller room hides the roof behind it. Edges are inclusive.
 */
export function pickTopElevation(rooms: readonly Room[], ray: Ray): number | null {
  const org = [ray.origin.x, ray.origin.y, ray.origin.z];
  const dir = [ray.dir.x, ray.dir.y, ray.dir.z];
  let best: { t: number; top: number | null } | null = null;
  for (const r of rooms) {
    const lo = [r.x, r.y, r.base];
    const hi = [r.x + r.width, r.y + r.depth, round6(r.base + r.height)];
    let tMin = 0;
    let tMax = Infinity;
    let enter = -1; // axis of the entry face
    let miss = false;
    for (let i = 0; i < 3; i++) {
      const o = org[i] ?? 0;
      const d = dir[i] ?? 0;
      const l = lo[i] ?? 0;
      const h = hi[i] ?? 0;
      if (Math.abs(d) < 1e-12) {
        if (o < l || o > h) {
          miss = true;
          break;
        }
        continue;
      }
      let t1 = (l - o) / d;
      let t2 = (h - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      // On a tie (a ray through an edge) the top face wins: top edges are inclusive.
      if (t1 > tMin || (i === 2 && t1 === tMin && (dir[2] ?? 0) < 0)) {
        tMin = t1;
        enter = i;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) {
        miss = true;
        break;
      }
    }
    if (miss || !(tMax > 0) || !Number.isFinite(tMin)) continue;
    // Entry through the top face: the ray comes down onto it.
    const top = enter === 2 && (dir[2] ?? 0) < 0 ? (hi[2] ?? null) : null;
    if (!best || tMin < best.t) best = { t: tMin, top };
  }
  return best ? best.top : null;
}

export interface Footprint {
  x: number;
  y: number;
  width: number;
  depth: number;
}

/** The rectangle between two corners, or null when it has no width or no depth. */
export function footprint(a: GroundPoint, b: GroundPoint): Footprint | null {
  const width = round6(Math.abs(b.x - a.x));
  const depth = round6(Math.abs(b.y - a.y));
  if (!(width > 0) || !(depth > 0)) return null;
  return { x: round6(Math.min(a.x, b.x)), y: round6(Math.min(a.y, b.y)), width, depth };
}

/** What the scene draws as the preview, or null. `height` is null while it is only a footprint. */
export function previewBox(
  d: DrawState,
): (Footprint & { base: number; height: number | null }) | null {
  if (d.phase === 'idle' || !d.a || !d.b) return null;
  const f = footprint(d.a, d.b);
  if (!f) return null;
  if (d.phase !== 'height') return { ...f, base: d.base, height: null };
  const h = parseHeight(d.heightText);
  return { ...f, base: d.base, height: h.ok ? h.metres : defaultHeight() };
}

function pointAt(e: ToolPointerEvent): GroundPoint | null {
  if (host) return host.groundAt(e.x, e.y, state.base);
  return state.base === 0 ? e.ground : null;
}

export function setHeightText(text: string): void {
  if (state.phase === 'height') set({ heightText: text, error: null });
}

/** Runs `room.drawBox` with the typed height. A refused height stays in the prompt. */
export function confirmHeight(): boolean {
  const d = state;
  if (d.phase !== 'height' || !d.a || !d.b) return false;
  const f = footprint(d.a, d.b);
  if (!f) {
    resetDraw();
    return false;
  }
  const h = parseHeight(d.heightText);
  if (!h.ok) {
    set({ error: h.error });
    return false;
  }
  const result = registry.run('room.drawBox', { ...f, base: d.base, height: h.metres }, 'mouse');
  if (!result.ran) {
    set({ error: 'The room could not be added.' });
    return false;
  }
  resetDraw();
  return true;
}

/** Esc: abandon the gesture and leave the tool. No undo step. */
export function cancelDraw(): void {
  resetDraw();
  if (getState().tool === 'drawBox') registry.run('tool.select', undefined, 'keyboard');
}

function finishSecond(b: GroundPoint, at: { x: number; y: number }): void {
  if (!state.a || !footprint(state.a, b)) return;
  set({ phase: 'height', b, heightText: defaultHeightText(), error: null, at });
}

export const drawBoxTool: Tool = {
  id: 'drawBox',
  pointerDown(e) {
    if (e.button !== 0) return;
    const at = { x: e.x, y: e.y };
    if (state.phase === 'idle') {
      let base = 0;
      const ray = host?.rayAt(e.x, e.y);
      if (ray) base = pickTopElevation(getState().project.model.rooms, ray) ?? 0;
      downXY = at;
      set({ base });
      const p = pointAt(e);
      if (!p) {
        downXY = null;
        return;
      }
      set({ phase: 'down', a: p, b: p, at, error: null });
    } else if (state.phase === 'second') {
      const p = pointAt(e);
      if (p) finishSecond(p, at);
    } else if (state.phase === 'height') {
      confirmHeight();
    }
  },
  pointerMove(e) {
    if (state.phase !== 'down' && state.phase !== 'second') return;
    const p = pointAt(e);
    if (p) set({ b: p, at: { x: e.x, y: e.y } });
  },
  pointerUp(e) {
    if (state.phase !== 'down') return;
    const start = downXY;
    const dragged = start && Math.hypot(e.x - start.x, e.y - start.y) > DRAG_THRESHOLD_PX;
    if (!dragged) {
      set({ phase: 'second' });
      return;
    }
    const p = pointAt(e);
    if (p && state.a && footprint(state.a, p)) finishSecond(p, { x: e.x, y: e.y });
    else resetDraw();
  },
  cancel() {
    resetDraw();
  },
};

registerTool(drawBoxTool);

// Any way of leaving the tool drops a half-made gesture, so it cannot come back stale (M1).
subscribe(() => {
  if (getState().tool !== 'drawBox') resetDraw();
});

/**
 * Esc while the draw box tool is active cancels the drawing, in the capture phase so it works
 * from the height field too. Returns a function that stops listening.
 */
export function attachDrawBoxKeys(target: Window = window): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const s = getState();
    if (s.tool !== 'drawBox' || s.dialog !== null) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    cancelDraw();
  };
  target.addEventListener('keydown', onKey, true);
  return () => target.removeEventListener('keydown', onKey, true);
}
