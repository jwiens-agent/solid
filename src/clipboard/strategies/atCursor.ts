// Paste at cursor (PLAN §3.10): the group's bounding-box south-west corner goes to the snapped
// cursor ground point; z is unchanged. Before the pointer has been over the canvas, the ghost
// sits on the originals.
import { snapValue } from '../../model/ops';
import type { PlacementInput, PlacementStrategy } from '../pipeline';
import type { Placement } from '../types';

export interface AtCursorState {
  at: { x: number; y: number } | null;
}

export interface AtCursorOptions {
  at: { x: number; y: number };
}

function snapped(p: { x: number; y: number }, input: PlacementInput): { x: number; y: number } {
  const { gridSize, snap } = input.settings;
  return { x: snapValue(p.x, gridSize, snap), y: snapValue(p.y, gridSize, snap) };
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function placeAt(at: { x: number; y: number }, input: PlacementInput): Placement {
  const { min } = input.payload.bounds;
  return { offset: { x: at.x - min.x, y: at.y - min.y, z: 0 } };
}

export const atCursor: PlacementStrategy<AtCursorState, AtCursorOptions> = {
  id: 'atCursor',
  parseOptions(raw) {
    const at = typeof raw === 'object' && raw !== null ? (raw as { at?: unknown }).at : undefined;
    const p = at as { x?: unknown; y?: unknown } | undefined;
    if (typeof at !== 'object' || at === null || !finite(p?.x) || !finite(p?.y)) {
      throw new Error('Paste at cursor needs at: { x, y } in metres');
    }
    return { at: { x: p.x, y: p.y } };
  },
  start(input, opts) {
    if (opts) return { placement: placeAt(snapped(opts.at, input), input) };
    return { preview: { at: input.cursor ? snapped(input.cursor, input) : null } };
  },
  place: (state, input) => (state.at ? placeAt(state.at, input) : { offset: { x: 0, y: 0, z: 0 } }),
  pointer(state, input) {
    // Off the canvas the ghost stays where it was.
    return input.cursor ? { at: snapped(input.cursor, input) } : state;
  },
  confirmOnClick: true,
};
