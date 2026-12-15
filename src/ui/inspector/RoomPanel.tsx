// Room fields and the Surfaces table (PLAN T14, R5.12).
import type { SurfaceSet } from '../../model/surfaces';
import { FACE_ORDER } from '../../model/room';
import { formatLength, parseLength, type UnitSystem } from '../../model/units';
import type { Room } from '../../model/types';
import styles from '../Inspector.module.css';
import { Field, type Commit } from './Field';
import { surfaceName } from '../../model/names';
import { TYPE_LABEL, boundaryLabel } from './format';
import { runFromInspector } from './run';

/** Parses a length typed in the project's units, then runs `make(metres)`. */
export function lengthCommit(
  system: UnitSystem,
  opts: { positive: boolean },
  make: (metres: number) => [string, unknown],
): Commit {
  return (text) => {
    const r = parseLength(text, system);
    if (!r.ok) return r.error;
    if (opts.positive && !(r.metres > 0)) return 'Must be above zero.';
    return runFromInspector(...make(r.metres));
  };
}

export function RoomFields({ room, system }: { room: Room; system: UnitSystem }) {
  const id = room.id;
  const len = (m: number) => formatLength(m, system);
  return (
    <section aria-label="Room" data-testid="inspector-room">
      <h3 className={styles.heading}>Room</h3>
      <Field
        field="room.name"
        label="Name"
        value={room.name}
        onCommit={(text) =>
          text.trim() === ''
            ? 'Enter a name.'
            : runFromInspector('room.setName', { roomId: id, name: text.trim() })
        }
      />
      <Field
        field="room.base"
        label="Base elevation"
        value={len(room.base)}
        onCommit={lengthCommit(system, { positive: false }, (base) => [
          'room.setBaseElevation',
          { roomId: id, base },
        ])}
      />
      <Field
        field="room.height"
        label="Height"
        value={len(room.height)}
        onCommit={lengthCommit(system, { positive: true }, (height) => [
          'room.setHeight',
          { roomId: id, height },
        ])}
      />
      <Field
        field="room.width"
        label="Width"
        value={len(room.width)}
        onCommit={lengthCommit(system, { positive: true }, (width) => [
          'room.setSize',
          { roomId: id, width },
        ])}
      />
      <Field
        field="room.depth"
        label="Depth"
        value={len(room.depth)}
        onCommit={lengthCommit(system, { positive: true }, (depth) => [
          'room.setSize',
          { roomId: id, depth },
        ])}
      />
    </section>
  );
}

/** One row per face: face, effective type with the override marker, boundary, partner count. */
export function SurfacesTable({ room, surfaces }: { room: Room; surfaces: SurfaceSet }) {
  return (
    <section aria-label="Surfaces" data-testid="inspector-surfaces">
      <h3 className={styles.heading}>Surfaces</h3>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Face</th>
            <th>Type</th>
            <th>Boundary</th>
            <th>Partners</th>
          </tr>
        </thead>
        <tbody>
          {FACE_ORDER.map((face) => {
            const s = surfaces.get(`${room.id}:${face}`);
            if (!s) return null;
            return (
              <tr key={face} data-testid={`surface-row-${face}`}>
                <td>
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() =>
                      runFromInspector('selection.selectSurface', {
                        roomId: room.id,
                        face,
                        toggle: false,
                      })
                    }
                  >
                    {surfaceName(room, face, s.type.effective)}
                  </button>
                </td>
                <td data-testid={`surface-row-${face}-type`}>
                  {TYPE_LABEL[s.type.effective]}
                  {s.type.overridden && (
                    <span className={styles.marker} title="Type overridden">
                      {' '}
                      (overridden)
                    </span>
                  )}
                </td>
                <td>{boundaryLabel(s.boundary).replace(/ \(.*\)$/, '')}</td>
                <td>{s.partners.length}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
