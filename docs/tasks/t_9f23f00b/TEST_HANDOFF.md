# T30 test handoff

Branch `feat/t30-room-first`. Setup in a fresh scratch copy under `$HOME`: `npm ci`, then `npx playwright install chromium` if needed.

## Commands
- Unit: `npm test --silent` (all files must pass; locally 112 files, 1843 tests at the time of writing, do not pin).
- `npm run typecheck`; `npx eslint . --ignore-pattern '.worktrees/**'`; `npm run build`.
- e2e, per spec file in Chromium: `npx playwright test --project=chromium e2e/room-first.spec.ts` (9 tests), then each edited spec below.

## Acceptance (PLAN T30) and where it is covered
| AC | Test | Expected |
|---|---|---|
| Click table (D52) | `src/features/selection/clickRule.test.ts`; `e2e/room-first.spec.ts` "click: unselected room..." | room first; then the surface; another room replaces; empty clears |
| Shift-click (Q20) | clickRule.test.ts; room-first "Shift-click adds a third room..." and "...second surface..." | adds room, removes room-level room, adds/removes surfaces; last surface off unselects the room |
| Inspector row, `s r`, Ctrl+A | room-first "an Inspector surface row still selects..." | unchanged behaviour |
| Esc steps up (D53) | commands.test.ts "selection.stepUp"; room-first "Esc steps up..." | surfaces -> rooms -> clear; no undo step |
| Commit before click (D54) | room-first "a typed width commits first..." | width applied (`room.setSize` precedes `selection.pick` in `__solid.log()`); selection = that surface; one Ctrl+Z restores 4 m only; second undoes the earlier step. No change to Field.tsx or Viewport.tsx was needed |
| Esc in a drag / paste preview | room-first last describe | drag cancelled, no `surface.push`, no `selection.stepUp` run, selection unchanged; same for paste preview |
| Pick under 2 ms, 50 rooms | `src/canvas/tools/select.test.ts` "a pick ... under 2 ms" | per-click time < 2 ms (raycast + rule) |
| T29 carry-over (a) | room-first "the first click picks the room, so pickSurface needs its one retry" | exactly two `selection.pick` runs |

## Mutation checks to record
1. In `clickRule.ts` make level `room` shift add instead of remove: `clickRule.test.ts` fails.
2. Make `stepUpResult` return `[]` for surfaces: commands.test.ts and clickRule.test.ts fail.
3. In `e2e/helpers/canvas.ts` `pickSurface`, delete the first `await clickAt(page, p);` of the retry: the "retry" test fails with "after two clicks ... the selection is [room:...]". I did this in a scratch change and restored the file (checked `git status`: helpers untouched).

## Existing specs edited (D68.2) and why
- `src/canvas/picking.test.ts`: click test now expects room first, then surface (R5.5 superseded by P2-R1).
- `src/features/selection/commands.test.ts`, `selection.tester.test.ts`, `src/keyboard/bindings.test.ts`, `src/ui/shortcuts/ShortcutManager.test.tsx`: Esc is bound to `selection.stepUp`; `selection.clear` keeps its id with no default key (Q28). Added tests for `selection.pick`/`stepUp`.
- `e2e/selection.spec.ts`: Shift-click on B's wall adds room B (then removes the room); Esc is two presses (surface -> room -> none); the draw-tool press test expects the room; the Esc rebinding test uses `selection.stepUp` ("Step selection up").
- `e2e/shared-shortcuts.spec.ts`: command id and name for the Esc binding.
- `e2e/clipboard.spec.ts` AC9, `e2e/edit-surface.spec.ts` AC9, `e2e/edit-surface.tester.spec.ts`: the mixed selection (room + a surface of another room) can no longer be built by `s r` then Shift-click on a wall (Shift-click adds the room). It is now built by picking B's wall and Shift-clicking A's wall (adds room A). The assertions on what is copied/moved are unchanged except for the selection order.

## Results here (sandbox, Chromium only; Firefox cannot render here)
Unit, typecheck, lint, build pass. Each e2e spec file passed in Chromium individually; room-first passed three times in a row (`--repeat-each=3`). Firefox and the CI run time: via exact-head CI.
