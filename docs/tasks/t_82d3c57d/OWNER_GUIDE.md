# T32 owner guide: moves land on grid lines

## What changed

With snapping on, arrow keys now move things **onto the next grid line**, not just by one step from wherever they are. A room or wall that sits between lines comes onto a line with one press. A new command, **Snap selection to grid** (`Ctrl+Shift+G`; on a Mac, Control+Shift+G), puts every face of the selected rooms (or the selected walls/surfaces) on the nearest grid line and keeps shared walls shared. Dragging a wall already ended on a grid line; it still does. With snapping off, arrows move exactly one step as before.

## Try it

```
npm run dev
```

1. Draw a room, then set its width to 4.1 m in the Inspector. Select the room, press `→` with snapping on: it moves to the next grid line.
2. Select the room's east wall, press `→`: the wall goes to the next line, then a full step each press. `Shift+→` goes ten lines.
3. Draw two rooms touching at an off-grid wall, select both (`Ctrl+A`), press `Ctrl+Shift+G`: every face is on a line, and the wall is still shared (select it: the Inspector shows the partner).
4. Press `Ctrl+Z`: both rooms go back in one step.
5. Press `g s` to turn snapping off, select a room, press `→`: it moves exactly one step. Snap selection to grid still works with snapping off.
6. If a neighbour is too thin to give way, the face stops short and the status bar names that room.

## Files worth reading, in order

1. `src/model/gridSnap.ts`: the rules (next line, group delta, snap rooms/surfaces).
2. `src/features/nudge/commands.ts`: nudge with snapping on/off.
3. `src/features/gridSnap/commands.ts`: the new command.
4. `src/model/gridSnap.test.ts`, `src/features/nudge/gridLines.test.ts`, `src/features/gridSnap/commands.test.ts`.
5. `src/model/p2.random.test.ts`: the random edit/undo/redo test.
6. `e2e/grid-snap.spec.ts`.

## Known limits

- The drag code (`src/canvas/**`) was not changed (T33 owns it); it already ends on lines.
- Firefox e2e is covered only by CI, not run in my sandbox.
- A multi-room group snap uses one delta for the whole group (Q21), so rooms that were off-grid relative to each other stay that way when nudging. Snap selection to grid fixes each room.
