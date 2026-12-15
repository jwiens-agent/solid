# T32 notes for the owner guide (T37 merges these)

- Nudge (arrows, Shift+arrows) with snapping on goes to the next grid line; with snapping off it moves one or ten steps.
- Snap selection to grid: `Ctrl+Shift+G` (Control+Shift+G on a Mac). Works with snapping on or off. Shared walls stay shared. One Ctrl+Z undoes it.
- If a neighbouring room is too thin to give way, the face stops short and the status bar names that room.

Round 3: Snap selection to grid on selected surfaces now follows the same rules as on rooms: only the walls that shared a plane with a selected surface before Snap started move, each shared wall goes to one line, and the result no longer depends on the click order. The message names only unselected rooms that really blocked a wall.
