import type { SurfaceType } from '../model/types';
import { SURFACE_COLORS, SURFACE_LABELS } from './sceneSync';

const ORDER: SurfaceType[] = ['floor', 'externalWall', 'internalWall', 'ceiling', 'roof'];

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** A small colour key over the viewport: which colour is which surface type. */
export function Legend() {
  return (
    <ul
      className="viewport-legend"
      data-testid="legend"
      aria-label="Surface type colours"
      style={{
        position: 'absolute',
        right: 12,
        bottom: 12,
        margin: 0,
        padding: '6px 10px',
        listStyle: 'none',
        background: 'rgba(37, 42, 51, 0.85)',
        border: '1px solid #333a46',
        borderRadius: 4,
        pointerEvents: 'none',
      }}
    >
      {ORDER.map((t) => (
        <li key={t} data-type={t} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span
            data-swatch={hex(SURFACE_COLORS[t])}
            style={{
              width: 10,
              height: 10,
              background: hex(SURFACE_COLORS[t]),
              display: 'inline-block',
            }}
          />
          {SURFACE_LABELS[t]}
        </li>
      ))}
    </ul>
  );
}
