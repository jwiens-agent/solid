// Nudge commands (PLAN T13, D11, D38, R5.7, R5.9; PLAN P2 T32, D56, D57). Eight commands: the four
// arrows move by one grid step, Shift+arrow by ten. With any room selected they move the selected
// rooms in plan (Up = north, +y) and leave selected surfaces alone. Otherwise Up and Right push each
// selected surface out, Down and Left pull it in. Each run is one undo step.
// With snapping on, a nudge goes to grid lines (D56): a surface plane, or the lowest corner of the
// room group (D57), moves to the next line strictly beyond it (the tenth for Shift). With snapping
// off it moves exactly one or ten steps from where it is, as in Phase 1.
import { registry } from '../../core/registry';
import type { SelectionItem } from '../../core/state';
import { round6 } from '../../model/geometry';
import { nextGridLine, nudgeGroupDelta } from '../../model/gridSnap';
import { moveRooms, partnerSet, pushFace } from '../../model/ops';
import { faceBounds, faceNormal } from '../../model/room';
import { deriveSurfaces, surfaceId } from '../../model/surfaces';
import type { Model } from '../../model/types';
import { pushSelectedSurfaces, selectedSurfaces } from '../surface/pushSelected';

const LARGE_STEPS = 10;

interface Direction {
  id: string;
  name: string;
  key: string;
  /** Plan direction for rooms, and the sign of a surface push (+ out, - in). */
  dx: number;
  dy: number;
  sign: 1 | -1;
}

const DIRECTIONS: readonly Direction[] = [
  { id: 'up', name: 'up', key: 'ArrowUp', dx: 0, dy: 1, sign: 1 },
  { id: 'down', name: 'down', key: 'ArrowDown', dx: 0, dy: -1, sign: -1 },
  { id: 'left', name: 'left', key: 'ArrowLeft', dx: -1, dy: 0, sign: -1 },
  { id: 'right', name: 'right', key: 'ArrowRight', dx: 1, dy: 0, sign: 1 },
];

/**
 * Snapping on: every selected surface plane goes to the `steps`-th grid line strictly beyond it in
 * the nudge direction, through `pushFace` (partners move with it, R5.8; the R5.9 clamp holds). A
 * partner set moves once, for the first selected surface of it (D38).
 */
function nudgeSurfacesToLines(
  model: Model,
  selection: readonly SelectionItem[],
  sign: 1 | -1,
  steps: number,
  grid: number,
): Model {
  let next = model;
  const done = new Set<string>();
  for (const s of selectedSurfaces(selection)) {
    const set = deriveSurfaces(next);
    if (!set.get(surfaceId(s.roomId, s.face))) continue;
    const closure = partnerSet(set, s.roomId, s.face).map((m) => surfaceId(m.roomId, m.face));
    if (closure.some((id) => done.has(id))) continue;
    for (const id of closure) done.add(id);
    const room = next.rooms.find((r) => r.id === s.roomId)!;
    const n = faceNormal(s.face);
    const out = n.x + n.y + n.z > 0 ? 1 : -1;
    const plane = faceBounds(room, s.face).plane;
    const target = nextGridLine(plane, grid, (sign * out) as 1 | -1, steps);
    next = pushFace(next, s.roomId, s.face, round6((target - plane) * out), grid);
  }
  return next;
}

for (const large of [false, true]) {
  for (const d of DIRECTIONS) {
    const steps = large ? LARGE_STEPS : 1;
    registry.register({
      id: large ? `nudge.${d.id}Large` : `nudge.${d.id}`,
      name: large ? `Nudge ${d.name} by 10 steps` : `Nudge ${d.name}`,
      description: `Nudge the selection ${d.name} by ${steps === 1 ? 'one grid step' : '10 grid steps'}. With snapping on it goes to the next grid line${steps === 1 ? '' : ' (the tenth)'}. Selected rooms move in plan (up is +y); with no room selected, selected surfaces are pushed ${d.sign > 0 ? 'out' : 'in'}.`,
      category: 'Nudge',
      defaultKeys: [large ? `Shift+${d.key}` : d.key],
      isEnabled: (ctx) => ctx.state.selection.length > 0,
      run: (ctx) => {
        const grid = ctx.state.project.settings.gridSize;
        const snap = ctx.state.project.settings.snap;
        const distance = steps * grid;
        const selection = ctx.state.selection;
        const rooms = selection.filter((i) => i.kind === 'room');
        if (rooms.length > 0) {
          ctx.transact('Nudge rooms', (m) => {
            const ids = rooms.map((r) => r.roomId);
            if (!snap) return moveRooms(m, ids, { x: d.dx * distance, y: d.dy * distance });
            const moved = m.rooms.filter((r) => ids.includes(r.id));
            if (moved.length === 0) return m;
            const axis = d.dx !== 0 ? 'x' : 'y';
            const dir = (d.dx !== 0 ? d.dx : d.dy) as 1 | -1;
            const delta = nudgeGroupDelta(moved, axis, dir, steps, grid);
            return moveRooms(m, ids, { x: axis === 'x' ? delta : 0, y: axis === 'y' ? delta : 0 });
          });
        } else if (selectedSurfaces(selection).length > 0) {
          ctx.transact('Nudge surfaces', (m) =>
            snap
              ? nudgeSurfacesToLines(m, selection, d.sign, steps, grid)
              : pushSelectedSurfaces(m, selection, d.sign * distance, grid),
          );
        }
      },
    });
  }
}
