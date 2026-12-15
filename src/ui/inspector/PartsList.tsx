// The parts of a partly shared surface (PLAN T35, D64, P2-R4): one row per part with its boundary,
// partner and area, and a total that equals the surface area. Display only. Each row carries
// data-part-index (the index into surfaceParts(...).parts) for the hover highlight (T36).
import { useEffect, useMemo } from 'react';
import { setPartHighlight } from '../../canvas/partHighlight';
import { surfaceParts } from '../../model/parts';
import type { SurfaceParts } from '../../model/parts';
import type { Surface, SurfaceSet } from '../../model/surfaces';
import type { Room } from '../../model/types';
import { formatArea, type UnitSystem } from '../../model/units';
import styles from '../Inspector.module.css';

export const OVERLAP_NOTE = 'Parts overlap because rooms overlap';

const BOUNDARY_WORD = { surface: 'Surface', outdoors: 'Outdoors', ground: 'Ground' } as const;

/**
 * The areas as shown, in the current units at the display precision. The total is the surface
 * area as formatArea shows it. Without overlap the rows are rounded together (largest remainder) so
 * they add up to the total to the last digit and each is within one last digit of its own value.
 * With overlapping partners each part is shown on its own (Q24).
 */
export function displayAreas(
  result: SurfaceParts,
  surfaceArea: number,
  system: UnitSystem,
): { total: string; parts: string[] } {
  const total = formatArea(surfaceArea, system);
  const unit = total.slice(total.indexOf(' ') + 1);
  const cents = (m2: number) => Math.round(parseFloat(formatArea(m2, system)) * 100);
  const text = (c: number) => `${(c / 100).toFixed(2)} ${unit}`;
  const shown = result.parts.map((p) => cents(p.area));
  if (!result.overlapping && result.parts.length > 1) {
    // Share the rounding by largest remainder: each row is the floor or ceil of its own value at
    // the display precision (never negative, within one last digit), and the rows add up exactly
    // to the displayed total. Ties go to the earlier part (the sort is stable).
    const factor = parseFloat(formatArea(1e6, system)) / 1e6;
    const exact = result.parts.map((p) => p.area * factor * 100);
    const frac = (v: number) => v - Math.floor(v);
    const floors = exact.map(Math.floor);
    let left = Math.round(parseFloat(total) * 100) - floors.reduce((a, b) => a + b, 0);
    const order = exact.map((_, i) => i).sort((a, b) => frac(exact[b]!) - frac(exact[a]!));
    for (const i of order) {
      if (left <= 0) break;
      floors[i]!++;
      left--;
    }
    for (let i = 0; i < shown.length; i++) shown[i] = floors[i]!;
  }
  return { total, parts: result.parts.map((_, i) => text(shown[i]!)) };
}

interface Props {
  surface: Surface;
  set: SurfaceSet;
  rooms: readonly Room[];
  system: UnitSystem;
}

export function PartsList({ surface, set, rooms, system }: Props) {
  const result = useMemo(() => surfaceParts(surface, set, rooms), [surface, set, rooms]);
  const shown = displayAreas(result, surface.area, system);
  // The hover highlight is view state (D65); leaving the list (selection change) clears it.
  useEffect(() => () => setPartHighlight(null), []);
  const hover = (i: number) => setPartHighlight(result.parts[i]!.rects, surface.normal);
  return (
    <div data-testid="parts">
      <p className={styles.subheading} data-testid="parts-heading">
        Parts
      </p>
      <ul className={styles.list}>
        {result.parts.map((p, i) => (
          <li
            key={i}
            data-testid="part-row"
            data-part-index={i}
            onPointerEnter={() => hover(i)}
            onPointerLeave={() => setPartHighlight(null)}
          >
            <span data-testid="part-boundary">{BOUNDARY_WORD[p.boundary]}</span>
            {p.partner && (
              <>
                {' — '}
                <span data-testid="part-partner">
                  {p.partner.roomName} · {p.partner.surfaceName}
                </span>
              </>
            )}
            {': '}
            <span data-testid="part-area">{shown.parts[i]}</span>
          </li>
        ))}
      </ul>
      {result.overlapping ? (
        <p className={styles.note} data-testid="parts-note">
          {OVERLAP_NOTE}
        </p>
      ) : (
        <p data-testid="parts-total">
          <span className={styles.label}>Total: </span>
          <span data-testid="parts-total-value">{shown.total}</span>
        </p>
      )}
    </div>
  );
}
