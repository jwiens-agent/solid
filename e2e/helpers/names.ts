// Surface names the e2e specs accept (PLAN T29, T31, D55, D66). The Inspector shows the generic
// name ("Wall 4"), never a compass label; this file accepts only the D55 name.

export type Face = 'bottom' | 'top' | 'north' | 'south' | 'east' | 'west';

// D55: Floor 1; Roof 1 or Ceiling 1 (by effective type); walls counter-clockwise from the south.
const GENERIC: Record<Face, string[]> = {
  bottom: ['Floor 1'],
  top: ['Roof 1', 'Ceiling 1'],
  south: ['Wall 1'],
  east: ['Wall 2'],
  north: ['Wall 3'],
  west: ['Wall 4'],
};

/** Every accepted label of a face: its D55 name (a top is Roof 1 or Ceiling 1 by effective type). */
export function surfaceLabels(face: Face): string[] {
  return [...GENERIC[face]];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A pattern for `toHaveText` that accepts any label of `face`, whole. With `room`, the text must be
 * "<room> · <label>", the way the Inspector shows a partner.
 */
export function surfaceLabel(face: Face, room?: string): RegExp {
  const labels = surfaceLabels(face).map(escape).join('|');
  return new RegExp(`^${room === undefined ? '' : `${escape(room)} · `}(?:${labels})$`);
}
