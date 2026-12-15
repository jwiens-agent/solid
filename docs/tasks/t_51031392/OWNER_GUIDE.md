# T36 Part hover highlight: owner guide

## What changed and why
When a surface is only partly shared (for example the east wall of room A with room B against
part of it), the Inspector lists its parts: a *Surface* part naming B's wall and an *Outdoors* part.
Now, when you move the mouse over a row of that list, that part lights up on the wall in the 3D
view (a cyan, semi-transparent overlay a few millimetres in front of the wall, on top of the yellow
selection highlight). Move the mouse off the row and it disappears. It works in the perspective and
the orthographic view. It is only a picture: nothing is added to the model, the undo history or the
saved file.

## Try it on the Mac
1. `cd` to the repo, `npm run dev` (or the built app), open the page.
2. Draw room A (4 x 3 floor, height 3). Draw room B (4 x 1.5) at x = 4, y = 2.5, so it touches
   part of A's east wall. Draw room C on top of A.
3. Select A's east wall (click it twice: room, then surface). The Inspector shows "Parts".
4. Hover the *Surface* row: the cyan overlay covers the strip B touches. Hover the *Outdoors*
   row: it covers the rest. Move off: it goes.
5. Press the projection button (or Ctrl+Shift+O) and repeat: same result in the ortho view.
6. Hover a row, then click another surface (selection change): the overlay clears. Hover a row,
   nudge B or press undo: the overlay clears. Edit menu undo count is unchanged by hovering.

## Files worth reading, in order
1. `src/canvas/partHighlight.ts`: the small observable (set, clear, onChange, probe); clears itself on selection or model change.
2. `src/canvas/sceneSync.ts`: draws the overlay quads, lifted 5 mm along the wall normal, drawn after the selection highlight.
3. `src/ui/inspector/PartsList.tsx`: pointer enter and leave on the rows; clears when the list goes away.
4. `src/canvas/partHighlight.test.tsx`, `src/ui/inspector/PartsList.test.tsx`: unit tests.
5. `e2e/parts-hover.spec.ts`: the O6 case in both projections.

## Known limits
- Hover only: a touch screen has no hover, so there the overlay does not appear.
- The overlay colour (cyan) is my choice; the look of the overlay on screen is checked by the
  tester's screenshots, not by pixel tests.
- Firefox runs through CI only if the sandbox cannot render it.
