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

1. Draw a box (`b`, drag, type a height). Select it (`s` `r`). Expect the fields filled in IP units.
2. Set Height to `9' 6"`, Enter. The room gets lower. Press `u` `t` (after Esc to leave the field): Height reads `2.896 m`. Type `3 m`, Enter: it reads `3 m`.
3. Type `abc` in Height, Enter: a red message, nothing changes, Ctrl+Z undoes only the earlier edits.
4. Draw a second box touching the first. Select the shared wall: boundary "Surface", a partner row with "full" or "partial". Click the partner row: its wall becomes selected.
5. Choose "External wall" for that wall: the note about geometry appears and the boundary stays. Click "Reset to automatic".
6. Select a room and a surface (Shift-click): "1 room, 1 surface selected", no fields.
7. Select a room, press an arrow key: the room moves and the Inspector updates.

## Files to read, in order

1. `src/features/room/commands.ts`, `src/features/surface/commands.ts`: the six commands.
2. `src/ui/inspector/format.ts`: all label and unit text.
3. `src/ui/inspector/Field.tsx`, `run.ts`: one editable field; running a command with source `inspector`.
4. `src/ui/inspector/RoomPanel.tsx`, `SurfacePanel.tsx`: the room and surface views.
5. `src/ui/Inspector.tsx`, `Inspector.module.css`: the panel.
6. Tests: `src/features/room/inspector.test.ts`, `src/ui/Inspector.test.tsx`, `src/ui/inspector/format.test.ts`, `e2e/inspector.spec.ts`.

## Known limits

- The note about type vs. boundary shows only when an override disagrees with the geometry.
- Width and depth edits keep the room's south-west corner fixed.
- The test input at the bottom of the panel stays (keyboard tests need a text field).
- Chromium and Firefox e2e were run locally; Chrome (branded) was not.
- No files outside the Files list were changed.
