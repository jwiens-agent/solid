# T12 Selection — test handoff

Branch `feat/t12-selection`. Kanban card t_1e8709fb.

## Setup
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_1e8709fb   # or a fresh scratch copy under $HOME
npm ci
export TMPDIR=$HOME/tmp; mkdir -p $TMPDIR
```
If port 4173 is busy (another card's preview server), copy `playwright.config.ts` to an untracked file with another port and pass `-c` to `npx playwright test`.

## Full suite
```
npm run typecheck && npm run lint && npm run check:keymap
npm test                    # vitest: 1437+ tests, all pass (this card adds ~30)
npm run e2e:chromium        # all specs
npm run e2e:firefox         # headed under Xvfb
```
`e2e/selection.spec.ts` has 8 tests per browser; all pass in both.

## Test cases (e2e/selection.spec.ts, real mouse and keyboard)
Two 4×3×3 m rooms are drawn through `room.drawBox`, then zoomed to extents. Face points come from `__solid.screenPoint(roomId, face)`.

1. **AC1 select.** Click room A's south wall: selection is exactly `[surface A south]`. Shift-click B's south wall: both. Shift-click B again: only A. Plain click on B: only B. Shift-click empty space: unchanged. Plain click on empty space: `[]`.
2. **R5.5 highlight.** Wall pixel is blue (0x4a90d9) unselected; after a click its red channel rises by more than 40 (yellow overlay); Esc restores blue. Pixels are polled because the first frame after a change is stale.
3. **AC2.** With nothing selected, keys `s` `r` change nothing, the log has one `selection.selectRoom` entry (`ran:false, reason:'disabled'`) and the status bar says "not available". After selecting a wall, `s` `r` gives `[room A]`.
4. **AC3.** With a surface selected, `s` shows the combo panel (`data-active=true`). Esc closes it and the selection stays, with no `selection.clear` run. A second Esc clears (logged once, source keyboard).
5. **Ctrl+A** selects both rooms.
6. **AC4.** Shift+middle-drag with nothing selected: `camera().pivot` = (7, 1.5, 1.5), the model centre. After `s r` on room A: pivot = (2, 1.5, 1.5), room A's bbox centre, and the camera moved.
7. **Press ownership (T11 D2).** Press on a wall, run `room.drawBox` mid-press, release: the select tool still gets the click, and the draw tool is idle.
8. **T16 check 11.** Open the shortcut manager (`k` `m`), remove Escape from "Clear selection", Save: Esc no longer clears. Reopen, Reset that command, Save: Esc clears again.

## Unit tests
- `src/canvas/picking.test.ts`: ray/face hits for all six faces, misses, nearest wins, shared wall tie, a camera-ray consistency check, the select tool's click / Shift-click / empty clicks / non-left button, and **AC5**: 300 surfaces (50 rooms), 2000 raycasts, logged as `pick: … ms per raycast` (about 0.017 ms here), asserted under 2 ms. Run `npx vitest run src/canvas/picking.test.ts --reporter=verbose` to see the log line.
- `src/features/selection/commands.test.ts`: the four commands, bad arguments (`bad-args`), unknown room (`disabled`), no-arg form with no cursor (`disabled`), default keys (`s r`, `Escape`, `Ctrl+A`), not an undo step.
- `src/canvas/sceneSync.test.tsx`: highlight of surface and of whole room, survives a model rebuild, clears.
- `src/ui/shortcuts/ShortcutManager.test.tsx`: its stand-in `test.e` (Esc) command was removed because a real command now owns the default Esc, and its test uses `selection.clear`.

## Edge cases to try by hand
- Click through to a face hidden behind a taller room: the nearer visible face is picked.
- Right-click and middle-click never select.
- Drag more than 4 px with the left button: no selection change (that gesture is T13).
- Esc with nothing selected: runs, changes nothing.
