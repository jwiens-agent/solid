// Paste adjacent (PLAN §3.10, D25): the group is shifted by its own bounding-box size along the
// chosen side, so it touches the originals' bounds. Starts on the right.
import type { PlacementStrategy } from '../pipeline';
import type { ClipboardPayload, Placement } from '../types';

export type Side = 'right' | 'back' | 'left' | 'front' | 'above' | 'below';

/** The cycle order of `side.next` (D25). */
export const SIDES: readonly Side[] = ['right', 'back', 'left', 'front', 'above', 'below'];

export interface AdjacentState {
  side: Side;
}

export interface AdjacentOptions {
  side: Side;
}

/** Offset that puts the group beside its copy-time bounds: right = east +x, back = north +y, above = +z. */
export function adjacentOffset(
  bounds: ClipboardPayload['bounds'],
  side: Side,
): Placement['offset'] {
  const w = bounds.max.x - bounds.min.x;
  const d = bounds.max.y - bounds.min.y;
  const h = bounds.max.z - bounds.min.z;
  switch (side) {
    case 'right':
      return { x: w, y: 0, z: 0 };
    case 'left':
      return { x: -w, y: 0, z: 0 };
    case 'back':
      return { x: 0, y: d, z: 0 };
    case 'front':
      return { x: 0, y: -d, z: 0 };
    case 'above':
      return { x: 0, y: 0, z: h };
    case 'below':
      return { x: 0, y: 0, z: -h };
  }
}

const isSide = (v: unknown): v is Side => SIDES.includes(v as Side);

export const adjacent: PlacementStrategy<AdjacentState, AdjacentOptions> = {
  id: 'adjacent',
  parseOptions(raw) {
    const side =
      typeof raw === 'object' && raw !== null ? (raw as { side?: unknown }).side : undefined;
    if (!isSide(side)) throw new Error(`Paste adjacent needs a side: ${SIDES.join(', ')}`);
    return { side };
  },
  start(input, opts) {
    if (opts) return { placement: { offset: adjacentOffset(input.payload.bounds, opts.side) } };
    return { preview: { side: 'right' } };
  },
  place: (state, input) => ({ offset: adjacentOffset(input.payload.bounds, state.side) }),
  act(state, action) {
    const m = /^side\.(.+)$/.exec(action);
    const name = m?.[1];
    if (name === 'next' || name === 'prev') {
      const i = SIDES.indexOf(state.side);
      return { side: SIDES[(i + (name === 'next' ? 1 : SIDES.length - 1)) % SIDES.length]! };
    }
    if (isSide(name)) return { side: name };
    throw new Error(`Unknown paste action: ${action}`);
  },
  confirmOnClick: true,
};
