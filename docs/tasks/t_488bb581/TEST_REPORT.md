# T25 test report

Branch feat/t25-open-confirm, fix round 1 (card t_d958b448), code head 02f57f6. Card t_488bb581, PR #30.
Browsers (developer and local run): Playwright 1.65.2, Chromium 159.0.8154.6, Firefox 159.0.

## Round 1 (§3.7)
- CI: `ci` run https://github.com/jwiens-agent/solid/actions/runs/48498862919 at head 02f57f6, completed, success. Unit: 96 files, 1626 tests passed. e2e: Chromium 127 passed, 0 skipped; Firefox 127 passed, 0 skipped (CI log). A later commit that only edits this report starts its own `ci` run; the tester checks that one at the final head.
- Local (developer): vitest 1626 passed; e2e Chromium 127 passed, Firefox 126 passed on the full run, then the one failure (the new dismiss test, a 5 s wait for the camera to stop under load) was fixed with a 20 s wait and passed 16/16 repeats in Firefox with 4 workers.
- The dismiss test now draws a room with the draw-box tool (undoable), checks Undo is available before and after the dismiss, the project equals `before` and the room is still there, then Ctrl+Z removes the room.
- Mutation (run once): in `openText`, on Cancel call `history.clear()` before returning. The dismiss test FAILED (Chromium): after Ctrl+Z the room count stayed 1, expected 0. Reverted; tree clean.
- Also: the "chosen and read" unit test now holds back `file.text()` and checks nothing is asked until it resolves; the bad-args text is `file.open takes { text: string; discard?: boolean }`.

## Earlier round

## Cases (all PASS)
Unit, `src/features/file/commands.test.ts` (developer) and `src/features/file/commands.tester.test.ts` (new):
- declined / accepted / discard:true / saved project / bad file / chooser order / chooser decline / cancelled or unreadable chooser (AC1, AC2): pass
- tester: `discard:'yes'` is rejected, nothing asked; decline twice asks twice, state kept; decline then accept loads; chooser over a clean project no question; chooser with invalid JSON over unsaved changes asks nothing: pass
e2e (`e2e/file.tester.spec.ts`, `e2e/file.spec.ts`, developer-written, run by me in Chromium: 14/14): AC3 accept, AC3 dismiss, AC4 no dialog, bad file/cancelled chooser, AC2 drawn room: pass. Firefox runs in CI.
Mutation: replacing the `isDirty()`/confirm check in `openText` with `if (false)` makes 5 unit tests fail (4 developer, 1 tester); restored, tree clean.

## Commands
- `npx vitest run src/features/file`: 41 passed
- `npm run typecheck && npm run lint`: clean
- `npm test`: 96 files, 1626 tests passed
- `npx playwright test e2e/file.spec.ts e2e/file.tester.spec.ts --project=chromium`: 14 passed
- Full e2e in both browsers: in CI.

## Acceptance criteria
AC1 (unit confirm behaviour), AC2 (chooser order/decline, unit + e2e), AC3 (e2e accept/dismiss), AC4 (e2e no dialog), AC5 (full suites): all covered. Uncovered: none.

## Handoff notes
Handoff was accurate (unit count 1621 plus my 5 = 1626). The port 4173 workaround was not needed here.
