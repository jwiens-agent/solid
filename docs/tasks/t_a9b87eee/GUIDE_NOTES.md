# T34 guide notes (for T37 to fold into the owner guide)

- **Room drag.** Select a room (one click on it). Then press on it and drag. In the plan (top), front or side views the room moves in the plane of the screen. It never moves toward or away from you. The lowest corner of the selection snaps to grid lines when snapping is on. All selected rooms move by the same amount, so shared walls stay shared. One Ctrl+Z puts it back. Esc during the drag puts it back with no undo step.
- **Click first.** A press-and-drag on a room that is not selected does nothing (Q22). Click it, then drag.
- **Straight-on means within 1 degree** of top, bottom, front, back, left or right (D59), in perspective or orthographic. Camera roll does not matter.
- **Other views.** In any other view the room does not move. The status bar says: "Rooms move only in a straight-on view (use the orbit cube or a view command)." once per drag. The click is not affected.
- **Surfaces** (a selected wall, roof or floor) still drag as in Phase 1, in every view.
- **Command:** `room.move { roomIds, dx, dy, dz }` (metres; dz changes the base elevation). `room.dragNotice` only shows the message above.
- **Probes** for tests: `__solid.probe('straightOn')` gives 'x' | 'y' | 'z' | null; `__solid.probe('roomDrag')` gives `{ active, moving, axis, roomIds, notices, dx, dy, dz }`.
