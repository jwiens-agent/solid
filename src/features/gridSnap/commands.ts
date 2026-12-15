// selection.snapToGrid (PLAN P2 T32, D58, Q25, Q30, Q31). Moves every face of the selected rooms, or
// the selected surfaces, to its nearest grid line through one shared planner (`pushMembers`), as one undo step. It runs
// whether or not snapping is on (Q30), and adds no step when nothing moves.
import { registry } from '../../core/registry';
import { snapRoomsToGrid, snapSurfacesToGrid } from '../../model/gridSnap';
import { selectedSurfaces } from '../surface/pushSelected';

registry.register({
  id: 'selection.snapToGrid',
  name: 'Snap selection to grid',
  description:
    'Move every face of the selected rooms (or the selected surfaces) to its nearest grid line. A shared wall moves in both rooms. Works with snapping on or off.',
  category: 'Selection',
  defaultKeys: ['Ctrl+Shift+G'],
  isEnabled: (ctx) => ctx.state.selection.length > 0,
  run: (ctx) => {
    const grid = ctx.state.project.settings.gridSize;
    const selection = ctx.state.selection;
    const roomIds = selection.filter((i) => i.kind === 'room').map((i) => i.roomId);
    const surfaces = selectedSurfaces(selection);
    if (roomIds.length === 0 && surfaces.length === 0) return;
    let blocked: string[] = [];
    ctx.transact('Snap selection to grid', (m) => {
      const r =
        roomIds.length > 0
          ? snapRoomsToGrid(m, roomIds, grid)
          : snapSurfacesToGrid(m, surfaces, grid);
      blocked = r.blockedBy;
      return r.model;
    });
    if (blocked.length > 0) {
      ctx.ui.notify(
        `Snap to grid: ${blocked.join(', ')} stopped a face short of its grid line (a room keeps at least one grid step).`,
      );
    }
  },
  toolbar: { group: 'edit', order: 30 },
});
