# T34: Room drag in straight-on views (owner guide)

**What changed.** You can now move rooms by dragging them. Select a room, then press on it and drag in the plan view (Top), the front view or a side view. The room slides in the screen plane and its lowest corner lands on grid lines (when snapping is on). Select two rooms and they move together, so a shared wall stays shared. One undo undoes the move. Esc during the drag cancels it. In a tilted view nothing moves; the status bar tells you why.

**Run it.** `npm run dev`, open the URL it prints (or use the production build: `npx vite build && npx vite preview`).

**Try it.**
1. Draw two rooms next to each other. Choose View > Top (or the orbit cube). Click one room (it becomes selected). Press on it, drag. Expect: it follows the mouse, a white preview shows where it will land, and on release it sits on grid lines. Same size as before.
2. Press Ctrl+Z. Expect: it jumps back in one step.
3. Drag again and press Esc before releasing. Expect: it goes back and Ctrl+Z does not undo anything extra.
4. Switch to the Front view and drag a selected room. Expect: it moves left/right and up/down (its base height changes), never toward the back. Do the same in the Right view.
5. Click one room, Shift+click the other, drag. Expect: both move together.
6. Orbit to a tilted view and drag a selected room. Expect: no movement, and once per drag the status bar reads "Rooms move only in a straight-on view (use the orbit cube or a view command)."
7. Press-drag on a room you have not selected. Expect: nothing moves (click it first).
8. Select a wall (click a room, click the wall) and drag it in a tilted view. Expect: the wall still pushes in and out as before.
9. Switch to orthographic (Ctrl+Shift+O) and repeat 1 and 4.

**Files worth reading, in order.**
1. `src/canvas/straightOn.ts`: which axis a view looks along (1 degree tolerance).
2. `src/features/room/commands.ts` (end of file): `room.move` and the status message command.
3. `src/canvas/tools/roomDrag.ts`: the drag itself (plane, snapping, preview, Esc).
4. `src/canvas/tools/select.ts`: the small hand-over to the room drag.
5. `src/canvas/picking.ts`: a `viewDirection` read for the camera.
6. Tests: `straightOn.test.ts`, `roomDrag.test.ts`, `src/features/room/move.test.ts`, `src/model/p2.random.test.ts`, `e2e/room-drag.spec.ts`.

**Known limits.** Only the first view (top/front/right and their opposites) within 1 degree counts as straight-on. Moving up or down in the front and side views changes the room's base elevation. Firefox could not be run in the sandbox; CI covers it. In the sandbox Chromium sometimes crashed under memory pressure; reruns passed.
