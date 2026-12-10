# T13 Surface drag and nudge: owner guide

## What changed and why
You can now drag a selected wall, floor or roof in or out with the mouse, and nudge selections with the arrow keys. Shift+arrow moves ten grid steps. If any room is selected, the arrows move the rooms instead of the surfaces. A drag shows a live outline and makes one undo step when you let go; Esc cancels it. Under the hood the draw box and picking now share one ray source, and the pointer code sends all moves of a press to the tool that got the press, even if the tool is switched mid-drag.

## Run it
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_82949cc1
npm ci && npm run dev
```
Draw a box (`r b` or the draw tool), switch to select.

## Manual checks
1. Click a wall, then drag it outward: an outline follows, snapped to the grid. Release: the room grows, one Ctrl+Z undoes it.
2. Drag, then press Esc before releasing: nothing changes.
3. With the wall selected press ArrowRight (grows one step), Shift+ArrowLeft (shrinks 10 steps but stops at one step).
4. Select a room (click a wall, then `s r`) and press arrows: the room moves, Up is north.
5. Select a room, Shift-click a wall of another room, press ArrowRight: only the first room moves.
6. Shift-click empty space with a wall selected: selection stays. Plain click: it clears.
7. Grid snap off (`g s`): drags are no longer snapped.

## Files to read, in order
1. `src/canvas/picking.ts` — the one ray host, `rayAt`, `groundAt`, the tie rules.
2. `src/canvas/pointer.ts` — moves go to the press owner.
3. `src/canvas/tools/select.ts` — the drag, preview, Esc.
4. `src/features/surface/commands.ts` and `pushSelected.ts` — `surface.push`.
5. `src/features/nudge/commands.ts` — the eight nudge commands.
6. `src/canvas/tools/drawBox.ts`, `Viewport.tsx` — now use the shared host.
7. `src/canvas/sceneSync.ts` — draws the drag outline.
8. Tests: `select.test.ts`, `nudge/commands.test.ts`, `e2e/edit-surface.spec.ts`.

## Known limits
- The preview is a wireframe of the changed rooms; the wall itself is not re-coloured.
- A drag moves one surface only (the pressed one) with its partners; other selected surfaces stay.
- Arrow keys in the paste preview are still reserved for T15b.
- Tested in Chromium and Firefox locally (122 e2e each) and by unit tests (1613). Not tested on the Mac or Safari.
Kanban card: t_82949cc1
