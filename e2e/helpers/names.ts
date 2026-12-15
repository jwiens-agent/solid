// Surface names the e2e specs accept (PLAN T29, D66). Today the Inspector shows the compass label
// ("West wall"); T31 switches it to the D55 generic name ("Wall 4"). Until T31 tightens this file,
// both are accepted, so the specs pass before and after it.

export type Face = 'bottom' | 'top' | 'north' | 'south' | 'east' | 'west';

const COMPASS: Record<Face, string[]> = {
  bottom: ['Bottom'],
  top: ['Top'],
  north: ['North wall'],
  south: ['South wall'],
  east: ['East wall'],
  west: ['West wall'],
};

// D55: Floor 1; Roof 1 or Ceiling 1 (by effective type); walls counter-clockwise from the south.
const GENERIC: Record<Face, string[]> = {
  bottom: ['Floor 1'],
  top: ['Roof 1', 'Ceiling 1'],
  south: ['Wall 1'],
  east: ['Wall 2'],
  north: ['Wall 3'],
  west: ['Wall 4'],
};

/** Every accepted label of a face: the compass label first, then the D55 name(s). */
export function surfaceLabels(face: Face): string[] {
  return [...COMPASS[face], ...GENERIC[face]];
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
