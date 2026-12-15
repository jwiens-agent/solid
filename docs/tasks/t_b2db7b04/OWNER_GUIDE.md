# T31 Generic surface names: owner guide

## What changed and why
Surfaces no longer have compass names such as "West wall". They are called Floor 1, Wall 1 to Wall 4, and Roof 1 or Ceiling 1. A name is worked out from the face and the surface's type, never saved, so moving, resizing, retyping or undoing a room never renumbers anything, and old project files open and save unchanged. This also prepares for rooms with more than four walls later.

Wall 1 is the wall the Front view looks at (the −y wall). Then count counter-clockwise from above: Wall 2 is the +x wall, Wall 3 the +y wall, Wall 4 the −x wall. The top is "Ceiling 1" when another room sits on it, otherwise "Roof 1".

## Try it on the Mac
1. `cd` into the project, `npm install` if needed, `npm run dev`, and open the address it prints.
2. Draw a box (toolbar, or `r`, then click two corners and give a height).
3. Click the box so the right-hand Inspector shows "Surfaces". Expected: rows Floor 1, Roof 1, Wall 3, Wall 1, Wall 2, Wall 4 (the order is the old order). No row says north, south, east or west.
4. Click the Wall 1 row. Expected: heading "Surface: Room 1 · Wall 1". Open "Geometry": "Outward normal: -y".
5. Draw a second room against the +x side of the first, so they share a wall. Select the first room's Wall 2. Expected: the partner row reads "Room 2 · Wall 4".
6. Draw or move a room on top of another. Select the lower room. Expected: its top row reads "Ceiling 1". Select that surface and change its type to Roof in the Inspector. Expected: "Roof 1". Undo: "Ceiling 1" again.
7. Move the room with the arrow keys, resize it in the Inspector, retype a wall, press Undo. Expected: every number stays the same.
8. Copy a room and press Ctrl+V to enter paste preview, then open the command palette and type "Paste side". Expected: "left (−x)", "right (+x)", "back (+y)", "front (−y)", "above", "below".
9. Open Project settings. Expected: the north angle, latitude and longitude still use compass words (that is intended).

## Files worth reading, in order
1. `src/model/names.ts`: the whole naming rule, about 30 lines.
2. `src/model/names.test.ts`: unit tests, the random-edit test and the "no compass words" source check.
3. `src/ui/inspector/format.ts`: the old compass label table is gone; partner names use `surfaceName`.
4. `src/ui/inspector/RoomPanel.tsx`, `SurfacePanel.tsx`: they show the generic names.
5. `src/features/paste/commands.ts`: paste side labels.
6. `src/ui/Inspector.test.tsx`: the Inspector is rendered for every face and finds no compass word.
7. `e2e/helpers/names.ts` and `e2e/names.spec.ts`: the browser checks.

## Known limits
- The Inspector row order is unchanged, so the walls appear as Wall 3, Wall 1, Wall 2, Wall 4.
- A few Phase 1 and T30-owned specs still talk about "south" and "east" in code and comments only; those are internal face ids, which stay.
- Firefox is not run in the sandbox (it cannot render); CI covers it.
