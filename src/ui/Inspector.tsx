// The Inspector (PLAN T14, R5.12, R5.3, R5.13, D38). One item selected: its room's fields, and for
// a surface its type and geometry. Several: a count by kind, no fields. The text input at the
// bottom is only for the keyboard tests (T8, R3.5).
import { useMemo } from 'react';
import { useAppState } from '../core/store';
import { deriveSurfaces } from '../model/surfaces';
import styles from './Inspector.module.css';
import { RoomFields, SurfacesTable } from './inspector/RoomPanel';
import { SurfacePanel } from './inspector/SurfacePanel';
import { selectionCount, unitSystem } from './inspector/format';

export function Inspector() {
  const selection = useAppState((s) => s.selection);
  const model = useAppState((s) => s.project.model);
  const units = useAppState((s) => s.project.settings.units);
  const surfaces = useMemo(() => deriveSurfaces(model), [model]);
  const system = unitSystem(units);

  const item = selection.length === 1 ? selection[0]! : null;
  const room = item ? model.rooms.find((r) => r.id === item.roomId) : undefined;
  const surface =
    item && item.kind === 'surface' ? surfaces.get(`${item.roomId}:${item.face}`) : undefined;

  const rooms = selection.filter((i) => i.kind === 'room').length;
  return (
    <aside className="inspector" data-testid="inspector">
      <h2 className={styles.title}>Inspector</h2>
      {item && room ? (
        <>
          <RoomFields key={room.id} room={room} system={system} />
          {item.kind === 'room' && <SurfacesTable room={room} surfaces={surfaces} />}
          {surface && (
            <SurfacePanel
              key={surface.id}
              surface={surface}
              rooms={model.rooms}
              system={system}
              set={surfaces}
            />
          )}
        </>
      ) : (
        <p data-testid="inspector-count">{selectionCount(rooms, selection.length - rooms)}</p>
      )}
      <input
        type="text"
        className={styles.scratch}
        aria-label="Inspector test input"
        data-testid="inspector-input"
      />
    </aside>
  );
}
