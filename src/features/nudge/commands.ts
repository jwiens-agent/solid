// Nudge commands (PLAN T13, D11, D38, R5.7, R5.9). Eight commands: the four arrows move by one
// grid step, Shift+arrow by ten. With any room selected they move the selected rooms in plan
// (Up = north, +y) and leave selected surfaces alone. Otherwise Up and Right push each selected
// surface out, Down and Left pull it in. Each run is one undo step.
import { registry } from '../../core/registry';
import { moveRooms } from '../../model/ops';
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

for (const large of [false, true]) {
  for (const d of DIRECTIONS) {
    const steps = large ? LARGE_STEPS : 1;
    registry.register({
      id: large ? `nudge.${d.id}Large` : `nudge.${d.id}`,
      name: large ? `Nudge ${d.name} by 10 steps` : `Nudge ${d.name}`,
      description: `Nudge the selection ${d.name} by ${steps === 1 ? 'one grid step' : '10 grid steps'}. Selected rooms move in plan (up is north); with no room selected, selected surfaces are pushed ${d.sign > 0 ? 'out' : 'in'}.`,
      category: 'Nudge',
      defaultKeys: [large ? `Shift+${d.key}` : d.key],
      isEnabled: (ctx) => ctx.state.selection.length > 0,
      run: (ctx) => {
        const grid = ctx.state.project.settings.gridSize;
        const distance = steps * grid;
        const selection = ctx.state.selection;
        const rooms = selection.filter((i) => i.kind === 'room');
        if (rooms.length > 0) {
          ctx.transact('Nudge rooms', (m) =>
            moveRooms(
              m,
              rooms.map((r) => r.roomId),
              { x: d.dx * distance, y: d.dy * distance },
            ),
          );
        } else if (selectedSurfaces(selection).length > 0) {
          ctx.transact('Nudge surfaces', (m) =>
            pushSelectedSurfaces(m, selection, d.sign * distance, grid),
          );
        }
      },
    });
  }
}
