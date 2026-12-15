# T32 owner guide: moves land on grid lines

## What changed

With snapping on, arrow keys now move things **onto the next grid line**, not just by one step from wherever they are. A room or wall that sits between lines comes onto a line with one press. A new command, **Snap selection to grid** (`Ctrl+Shift+G`; on a Mac, Control+Shift+G), puts every face of the selected rooms (or the selected walls/surfaces) on the nearest grid line and keeps shared walls shared. Dragging a wall already ended on a grid line; it still does. With snapping off, arrows move exactly one step as before.

## Try it

```
npm run dev
```

1. Draw a room. Press `g` then `s` to turn snapping off, select the room, press `→` and `↑` once each: it moves exactly one step (0.3048 m, a corner off the 0.5 m lines). Open Preferences and set the grid size to 0.5 m with snapping on. Press `→` once: x goes exactly to 0.5. Press `↑` once: y goes to the next 0.5 m line in that direction. The next `→` moves a full 0.5 m.
2. Select the room's east wall, press `→`: the wall goes to the next line, then a full step each press. `Shift+→` goes ten lines.
3. Draw two rooms touching at an off-grid wall, select both (`Ctrl+A`), press `Ctrl+Shift+G`: every face is on a line, and the wall is still shared (select it: the Inspector shows the partner).
4. Press `Ctrl+Z`: both rooms go back in one step.
5. Press `g s` to turn snapping off, select a room, press `→`: it moves exactly one step. Snap selection to grid still works with snapping off.
6. If a neighbour is too thin to give way, the face stops short and the status bar names that room.
7. Select several rooms in a row that share walls at off-grid positions (for example three side by side, 4.6 / 1 / 1 m wide, grid 1 m) and press `Ctrl+Shift+G`: all land on lines whatever order you selected them in, walls stay shared, no message, one `Ctrl+Z` undoes it.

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
- A multi-room group nudge uses one delta for the whole group (Q21), so rooms that were off-grid relative to each other stay that way when nudging. Snap selection to grid fixes each room.

## Round 2 notes

Snap selection to grid now moves only the rooms that shared a wall with a selected room before Snap started, and each shared wall goes to one line. A room that only touches a moved wall half-way through is left alone. The "stopped a face short" message now names only unselected rooms that really blocked a wall (too thin to shrink), never the rooms you selected. Check: two selected thin rooms side by side (0.1-0.3 and 0.3-2.1 on a 1 m grid) become 0-1 and 1-2 with a shared wall and no message.

## Round 3 notes

Surface selections now snap exactly like room selections: the partners of each selected surface are the ones from before Snap started, each shared wall goes to one line, and the click order does not matter. The "stopped a face short" message names only a room that really blocked a wall: it would have to shrink, it is already at the minimum size, and none of its own faces on that axis is selected. Check: on a 1 m grid, A 0 to 4.6, B 4.6 to 5.6, Thin 5.6 to 6.8; select the east faces of A and B and press Ctrl+Shift+G. The walls go to 4.8 and 5.8 and the message names Thin only, in either click order.
