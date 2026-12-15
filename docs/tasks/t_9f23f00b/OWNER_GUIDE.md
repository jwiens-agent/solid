# T30 owner guide: room-first selection

## What changed
Clicking a room now selects the whole room. A second click on one of its walls, floor or roof selects just that surface. `Esc` steps back: surfaces become their room, then nothing. If you type a value in the Inspector and then click the canvas, the value is applied first (one undo step), then the click happens (no undo step).

## Try it
Run `npm run dev`, open the page, draw two rooms.
1. Click a room: the whole room is highlighted. Expected: Inspector shows the room.
2. Click one of its walls: only that wall. Click the top: only the top.
3. Press `Esc`: the room again. Press `Esc` again: nothing selected.
4. Click room A, Shift-click room B: both rooms. Shift-click a wall of B: B is removed.
5. Select a room, type 6 in the width field (do not press Enter), click one of its walls. Expected: the width changes to 6 ft, that wall is selected. `Ctrl+Z` once: width back; selection is not an undo step.
6. Start dragging a wall and press `Esc`: the drag cancels, the selection stays.

## Files to read, in order
1. `src/features/selection/clickRule.ts`: the click table and the Esc step.
2. `src/features/selection/commands.ts`: `selection.pick`, `selection.stepUp`; `selection.clear` keeps its id without a key.
3. `src/canvas/tools/select.ts`: the click now runs `selection.pick`.
4. `e2e/room-first.spec.ts` and `clickRule.test.ts`: the tests.
5. `docs/tasks/t_9f23f00b/TEST_HANDOFF.md`: edited Phase 1 tests and why.

## Limits
Firefox is checked by CI only. User-facing text for the owner guide is in `GUIDE_NOTES.md` (T37 merges it). Selecting a surface of a room from the Inspector list is unchanged.
