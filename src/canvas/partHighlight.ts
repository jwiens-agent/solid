// The part hover highlight (PLAN T36, D65, P2-R4.3): the rectangles of the part the pointer is on
// in the Inspector's parts list. View state only, like cameraController: not in the store, not in
// history, not in the project file. Cleared when the selection or the model changes (undo too).
import { getState, subscribe } from '../core/store';
import type { Vec3 } from '../model/types';
import { registerProbe } from '../testing/probes';

export type PartRects = readonly (readonly Vec3[])[];

export interface PartHighlightState {
  rects: PartRects;
  /** The surface's outward normal; the overlay is lifted along it (a few millimetres). */
  normal: Vec3 | null;
}

let current: PartHighlightState | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const l of [...listeners]) l();
}

/** Sets the highlight to `rects` (world coordinates), or clears it with null or no rectangles. */
export function setPartHighlight(rects: PartRects | null, normal: Vec3 | null = null): void {
  const next = rects && rects.length > 0 ? { rects, normal } : null;
  if (next === null && current === null) return;
  current = next;
  emit();
}

/** The rectangles highlighted now, or null. */
export function getPartHighlight(): PartRects | null {
  return current ? current.rects : null;
}

/** The highlight with its lift direction, for the renderer. */
export function getPartHighlightState(): PartHighlightState | null {
  return current;
}

/** Calls `fn` on every change. Returns the function that stops it. */
export function onChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

// Clear on a selection change and on any model change (an edit, undo or redo replaces the rooms).
let lastSelection: unknown = getState().selection;
let lastRooms: unknown = getState().project.model.rooms;
subscribe(() => {
  const { selection, project } = getState();
  const changed = selection !== lastSelection || project.model.rooms !== lastRooms;
  lastSelection = selection;
  lastRooms = project.model.rooms;
  if (changed) setPartHighlight(null);
});

registerProbe('partHighlight', () => getPartHighlight());
