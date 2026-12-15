// The selected surface: type, boundary condition, partners and geometry (PLAN T14, R5.3, R5.13).
import { useState } from 'react';
import { surfaceName } from '../../model/names';
import { SURFACE_TYPES } from '../../model/room';
import type { Partner, Surface, SurfaceSet } from '../../model/surfaces';
import { formatArea, type UnitSystem } from '../../model/units';
import type { Room, SurfaceType } from '../../model/types';
import styles from '../Inspector.module.css';
import { PartsList } from './PartsList';
import { runFromInspector } from './run';
import {
  TYPE_LABEL,
  TYPE_NOTE,
  boundaryLabel,
  normalLabel,
  overlapText,
  partnerName,
  typeDisagrees,
  vertexText,
} from './format';

interface Props {
  surface: Surface;
  rooms: readonly Room[];
  system: UnitSystem;
  /** All derived surfaces, for the parts list (T35). */
  set: SurfaceSet;
}

export function SurfacePanel({ surface: s, rooms, system, set }: Props) {
  const [error, setError] = useState<string | null>(null);
  const nameOf = (id: string) => rooms.find((r) => r.id === id)?.name ?? id;
  const room = rooms.find((r) => r.id === s.roomId);
  const AUTO = '';
  // A partner's top is a ceiling unless its owner retyped it (the partner is this surface).
  const partnerLabel = (p: Partner) =>
    partnerName(
      nameOf(p.roomId),
      p.face,
      p.face === 'top'
        ? (rooms.find((r) => r.id === p.roomId)?.typeOverrides?.top ?? 'ceiling')
        : undefined,
    );

  const onType = (value: string) => {
    const base = { roomId: s.roomId, face: s.face };
    setError(
      value === AUTO
        ? runFromInspector('surface.resetType', base)
        : runFromInspector('surface.setType', { ...base, type: value as SurfaceType }),
    );
  };
  const reset = () => onType(AUTO);

  return (
    <section aria-label="Surface" data-testid="inspector-surface">
      <h3 className={styles.heading}>
        Surface: {nameOf(s.roomId)} · {surfaceName(room, s.face, s.type.effective)}
      </h3>
      <div className={styles.row}>
        <label className={styles.field}>
          <span>Type</span>
          <select
            data-field="surface.type"
            data-testid="surface-type"
            value={s.type.overridden ? s.type.effective : AUTO}
            onChange={(e) => onType(e.target.value)}
          >
            <option value={AUTO}>Automatic ({TYPE_LABEL[s.type.auto]})</option>
            {SURFACE_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          data-field="surface.reset"
          data-testid="surface-reset"
          onClick={reset}
        >
          Reset to automatic
        </button>
        {error !== null && (
          <p role="alert" className={styles.error} data-testid="error-surface-type">
            {error}
          </p>
        )}
      </div>
      <p data-testid="type-state" className={styles.label}>
        {s.type.overridden
          ? `Type overridden (automatic: ${TYPE_LABEL[s.type.auto]})`
          : 'Type is automatic'}
      </p>
      <p data-testid="boundary">
        <span className={styles.label}>Boundary: </span>
        <span data-testid="boundary-value">{boundaryLabel(s.boundary)}</span>
      </p>
      {typeDisagrees(s) && (
        <p className={styles.note} data-testid="type-note">
          {TYPE_NOTE}
        </p>
      )}
      {s.boundary === 'surface' && (
        <div data-testid="partners">
          <h4 className={styles.subheading}>Partners</h4>
          <ul className={styles.list}>
            {s.partners.map((p) => (
              <li key={p.surfaceId}>
                <button
                  type="button"
                  className={styles.link}
                  data-testid="partner-row"
                  onClick={() =>
                    runFromInspector('selection.selectSurface', {
                      roomId: p.roomId,
                      face: p.face,
                      toggle: false,
                    })
                  }
                >
                  <span data-testid="partner-name">{partnerLabel(p)}</span>
                  {' — '}
                  <span data-testid="partner-overlap">{overlapText(p, system)}</span>{' '}
                  <span data-testid="partner-tag">{p.full ? 'full' : 'partial'}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <PartsList surface={s} set={set} rooms={rooms} system={system} />
      <details data-testid="geometry">
        <summary>Geometry</summary>
        <p data-testid="geometry-normal">Outward normal: {normalLabel(s.face)}</p>
        <p data-testid="geometry-area">Area: {formatArea(s.area, system)}</p>
        <p className={styles.label}>Vertices (counterclockwise, seen from outside)</p>
        <ol className={styles.list} data-testid="geometry-vertices">
          {s.vertices.map((v, i) => (
            <li key={i} data-vertex={`${v.x},${v.y},${v.z}`}>
              {vertexText(v, system)}
            </li>
          ))}
        </ol>
        {s.partners.map((p) => (
          <div key={p.surfaceId} data-testid="geometry-overlap">
            <p className={styles.label}>Overlap with {partnerLabel(p)}</p>
            <ol className={styles.list}>
              {p.overlap.map((v, i) => (
                <li key={i} data-vertex={`${v.x},${v.y},${v.z}`}>
                  {vertexText(v, system)}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </details>
    </section>
  );
}
