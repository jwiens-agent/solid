# T35 Parts of a partly shared surface: owner guide

## What changed and why
When a room touches only part of another room's wall (or floor, or roof), the Inspector used to say
only "Surface" for the whole wall. Now the surface panel has a **Parts** list: one row for each room
touching it, and one for the rest that faces outdoors (or the ground). The areas add up to the wall's
area. Parts are worked out from the overlaps the app already keeps; nothing new is saved.

## Try it on the Mac
1. `cd` to the repo, `npm ci` (first time only) and `npm run dev`; open the address it prints.
2. Draw room A (any size). Draw room B so one of its walls stands against **part** of A's east wall
   (B's y range inside A's, B's x starting at A's east edge). Draw room C on top of A (same footprint,
   base = A's height).
3. Click A's east wall (the Inspector title reads "Surface: Room 1 · Wall 2").

## Manual checks
1. **Partial wall.** Parts shows "Surface — Room 2 · Wall 4: <B's area>" and "Outdoors: <rest>". Total
   shows A's wall area, equal to the two added together.
2. **Units.** Switch between IP and SI with the toolbar **Toggle units** (`u t`). Areas change units and still add
   up to the Total.
3. **Move B and undo.** Place B so it straddles A's +y edge (part of B beyond A), select B, nudge it up with an arrow key, reselect A's east wall: the areas followed. Press
   Control+Z (on a Mac too): they return.
4. **Floors.** A's floor shows one part, Ground. C's floor shows one part, Surface — Room 1 · Ceiling 1.
5. **Lone and fully shared surfaces** show one part with the whole area.
6. **Overlapping rooms.** Put B and a second room D against the same wall so B and D overlap each
   other: each keeps its own area, the Outdoors part uses the union, and the note "Parts overlap
   because rooms overlap" replaces the Total line.

## Files worth reading, in order
1. `src/model/surfaces.ts`: `exposedBoundary` moved out of `deriveSurfaces` (no behaviour change).
2. `src/model/parts.ts`: `surfaceParts(surface, set, rooms?)`, the whole calculation.
3. `src/model/parts.test.ts`: the cases from the plan.
4. `src/ui/inspector/PartsList.tsx`: the rows, total and note; `displayAreas` keeps displayed sums exact.
5. `src/ui/inspector/SurfacePanel.tsx`, `src/ui/Inspector.tsx`: the list placed in the panel.
6. `e2e/parts.spec.ts`: the owner's O6 case in a real browser.

## For the hover highlight (T36)
Each part has `rects`: its rectangles in world coordinates (4-vertex loops in the surface's plane).
Each list row has `data-part-index` equal to the part's index in `surfaceParts(...).parts`.

## Known limits
- Box rooms only (rectangles); polygon rooms need a polygon union later.
- An exposed area under 1e-6 m² is not shown.
- Firefox and the full e2e suite are covered by exact-head CI; this sandbox's Chromium crashed
  intermittently on some older specs (its /tmp is full), see TEST_HANDOFF.md.
