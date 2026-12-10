# T12 Selection — owner guide

## What changed and why
You can now select things. Click a wall, floor or roof to select it; Shift-click adds or removes it; clicking empty space clears. `s` `r` grows the selection to whole rooms, Ctrl+A selects every room, Esc clears. Selected faces show a yellow overlay. The orbit pivot (Shift+middle-drag) was already written to follow the selection; this card makes it testable end to end. Picking uses the nearest visible face under the pointer, the same rule the draw tool uses for its first corner.

## Run it
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_1e8709fb
npm ci && npm run dev
```
## Manual checks
1. Press `b`, draw a room (corner, corner, height). Press `Escape` to return to the select tool if needed. Click a wall: yellow overlay. Expected: the wall is highlighted.
2. Shift-click the roof: both highlighted. Shift-click the roof again: only the wall.
3. Click empty background: highlight disappears.
4. Click a wall, press `s` then `r`: all six faces highlight.
5. Clear, then press `s` `r`: the status bar says "Select room is not available now".
6. Select a wall, press `s`: the combo panel opens. Esc closes it and the wall stays selected. Esc again clears.
7. With a room selected, Shift+middle-drag: the view turns around that room. With nothing selected it turns around the whole model.
8. Press `k` `m`, remove Escape from "Clear selection", Save: Esc no longer clears. Reopen, press Reset on that row, Save: Esc works again.

## Files to read, in order
1. `src/canvas/picking.ts` — ray-to-face picking.
2. `src/canvas/tools/select.ts` — click handling, only calls commands.
3. `src/features/selection/commands.ts` — the four commands.
4. `src/canvas/sceneSync.ts` — the highlight.
5. `src/canvas/Viewport.tsx`, `src/canvas/pointer.ts` — small wiring (pick host; cursor position accessor).
6. `src/canvas/picking.test.ts`, `src/features/selection/commands.test.ts`, `e2e/selection.spec.ts` — tests.
7. `src/ui/shortcuts/ShortcutManager.test.tsx` — a stand-in Esc command replaced by the real one.

## Limits
- Dragging a selected surface is T13 and is not done.
- Selecting a room by clicking is not there; use `s r`.
- There is no marquee selection.
- The highlight colour is fixed (yellow) and not in the legend.
- Perf was measured in Node (about 0.02 ms per pick), not in a browser.
