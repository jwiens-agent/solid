# T14 Inspector: owner guide

Kanban card: t_ecc14144

## What changed and why

The right-hand panel was an empty stub. It now shows what is selected. For one room it has fields for name, base elevation, height, width and depth, in the project's units (type `9' 6"` or `3 m`), and a table of the room's six surfaces. For one surface it shows a type menu ("Automatic (…)" plus the five types, and a "Reset to automatic" button), the boundary condition (Outdoors, Ground or Surface), the partner surfaces with overlap size and area, and a Geometry section with the normal and the four corner points. With several items selected it only shows a count, for example "1 room, 2 surfaces selected".

Six new commands do the edits (`room.setName`, `room.setBaseElevation`, `room.setHeight`, `room.setSize`, `surface.setType`, `surface.resetType`). Each edit is one undo step. Run without arguments they move focus to the matching field.

## Run it

```
cd /Users/jwiens/hermes-workspace/repos/solid
npm run dev
```

## Manual checks

1. Draw a box (`b`, drag, type a height). Drawing does not select anything, so click one of its walls first, then press `s` `r`. Expect the room selected and the fields filled in IP units.
2. Set Height to `9' 6"`, Enter. The room gets lower. Press `u` `t` (after Esc to leave the field): Height reads `2.896 m`. Type `3 m`, Enter: it reads `3 m`.
3. Type `abc` in Height, Enter: a red message, nothing changes, Ctrl+Z undoes only the earlier edits. Now type `5` in Height (feet) and, without pressing Enter, click a wall of another room on the canvas. The `5` is committed as one undo step for the room the field showed, the field loses focus, and `s` `r` then works on the canvas. Ctrl+Z undoes just that edit. If you click the canvas with `abc` typed, the entry is dropped and nothing changes.
4. Draw a second box touching the first. Select the shared wall: boundary "Surface", a partner row with "full" or "partial". Click the partner row: its wall becomes selected.
5. Choose "External wall" for that wall: the note about geometry appears and the boundary stays. Click "Reset to automatic".
6. Select a room and a surface (Shift-click): "1 room, 1 surface selected", no fields.
7. Click a wall of a room and press ArrowUp (or ArrowRight for an east or west wall): the wall is pushed out by one grid step and the room's Depth (or Width) in the Inspector grows by that step right away. Select the room to see it.

## Files to read, in order

1. `src/features/room/commands.ts`, `src/features/surface/commands.ts`: the six commands.
2. `src/ui/inspector/format.ts`: all label and unit text.
3. `src/ui/inspector/Field.tsx`, `run.ts`: one editable field; running a command with source `inspector`.
4. `src/ui/inspector/RoomPanel.tsx`, `SurfacePanel.tsx`: the room and surface views.
5. `src/ui/Inspector.tsx`, `Inspector.module.css`: the panel.
6. Tests: `src/features/room/inspector.test.ts`, `src/ui/Inspector.test.tsx`, `src/ui/inspector/format.test.ts`, `e2e/inspector.spec.ts`.

## Round 1 fixes

- A typed value is no longer lost when you click the canvas or the panel changes: it commits once, to the room it was typed for (`Field.tsx`).
- Sizes typed in the Inspector are never cut below the grid step (a Height of 0.01 ft on a 1 ft grid becomes 1 ft).
- Tests now check the exact overlap text, the vertex order, all six Surfaces rows, and the full Internal wall override sequence.

## Known limits

- The note about type vs. boundary shows only when an override disagrees with the geometry.
- Width and depth edits keep the room's south-west corner fixed.
- The test input at the bottom of the panel stays (keyboard tests need a text field).
- Chromium and Firefox e2e were run locally; Chrome (branded) was not.
- No files outside the Files list were changed.
