# T12 Selection — test report

Head tested: 87b45ab (developer) plus tester files. PR #24.

## Tester tests
- `src/features/selection/selection.tester.test.ts` (7 cases, pass): selectRoom dedupes rooms; selectRoom with no selection is disabled and changes nothing (AC2); invalid face gives bad-args and leaves selection; clear/selectAll leave the model unchanged (no undo step); default keys `Escape` and `s r`; nearest face wins when a taller room is in front; a missed ray returns null.
- `e2e/selection.tester.spec.ts` (2 cases x 2 browsers, pass): right/middle click and a >4 px left drag never change selection, a plain click still selects; Esc with nothing selected is harmless, Ctrl+A selects the room.

## Developer tests re-run (all pass)
The 8 cases in `e2e/selection.spec.ts` in both browsers, `picking.test.ts` (including the AC5 timing), `commands.test.ts`, `sceneSync.test.tsx`.

## Commands and results
- `npm run typecheck && npm run lint && npm run check:keymap`: clean.
- `npm test`: 84 files, 1444 tests passed.
- `npx playwright test --project=chromium` (port 4191, own config copy): 94 passed.
- `xvfb-run -a npx playwright test --project=firefox` (port 4191): 94 passed.

## Acceptance criteria
AC1 (click, Shift-click, empty click): e2e test 1. AC2 (`s r`, not available): e2e test 3 plus my unit test. AC3 (Esc, combo pending): e2e test 4. AC4 (pivot): e2e test 6. AC5 (<2 ms per raycast): picking.test.ts. T16 Esc rebind and press ownership: e2e tests 8 and 7. None uncovered.

## Handoff notes
The handoff was accurate. `src/testing/hook.ts` is in the card's Files list but unchanged, since `screenPoint` already existed. CI result is recorded in the card summary.
