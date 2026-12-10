// The draw box tool (PLAN §3.6, R5.1). Two corners on the work plane, then a height. The work
// plane is the ground, or the top face under the first press, so drawing on a roof stacks a room
// (A2). Holding the `drawOnGround` modifier on the first press starts on the ground instead
// (D39). The tool keeps its gesture in a small observable of its own, not in the store; only the
// confirm writes, through `room.drawBox`. Esc abandons the gesture and adds no undo step.
import type { GroundPoint } from '../../core/command';
import { registry } from '../../core/registry';
import { getState, subscribe } from '../../core/store';
import { gestureChordFromEvent } from '@solid/keymap';
import { deriveSurfaces } from '../../model/surfaces';
import { isDrawOnGroundPress } from '../../prefs/gestures';
import { DRAG_THRESHOLD_PX } from '../pointer';
import { groundAt, hasPickHost, pickSurface, rayAt, type PickRay } from '../picking';
import { FOOT, formatLength, parseLength } from '../../model/units';
import { round6 } from '../../model/geometry';
import type { Room } from '../../model/types';
import { registerTool, type Tool, type ToolPointerEvent } from './types';
import { isSelectDragActive } from './select';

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

/** The ray type, shared with picking. */
export type Ray = PickRay;

/**
 * The elevation of the top face a press lands on, or null for the ground. The nearest hit
 * (picking's helper, D40) decides: a top face gives its elevation, a wall (or nothing) gives
 * the ground, so a taller room hides the roof behind it. Edges are inclusive, and a ray exactly
 * through a roof edge gives the roof.
 */
export function pickTopElevation(
  rooms: readonly Room[],
  ray: Ray,
  onGround = false,
): number | null {
  if (onGround || !(ray.dir.z < 0)) return null;
  const model = { ...getState().project.model, rooms };
  const hit = pickSurface(deriveSurfaces(model).all, ray);
  if (!hit || hit.face !== 'top') return null;
  const room = rooms.find((r) => r.id === hit.roomId);
  return room ? round6(room.base + room.height) : null;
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
  if (hasPickHost()) return groundAt(e.x, e.y, state.base);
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
      // The ground modifier (D39) is read on the first press only: the chord of this press is
      // checked against the gesture table. Later modifier changes do nothing.
      const chord = gestureChordFromEvent(e);
      const onGround = chord !== null && isDrawOnGroundPress(getState().prefs, chord);
      const ray = rayAt(e.x, e.y);
      if (ray) base = pickTopElevation(getState().project.model.rooms, ray, onGround) ?? 0;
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
    // A paste preview owns Esc (paste.cancel): the tool has nothing to cancel by then.
    if (s.tool !== 'drawBox' || s.dialog !== null || s.mode.kind !== 'idle') return;
    // A select drag that was started before the tool switched keeps Esc (D36): it cancels first.
    if (isSelectDragActive()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    cancelDraw();
  };
  target.addEventListener('keydown', onKey, true);
  return () => target.removeEventListener('keydown', onKey, true);
}
