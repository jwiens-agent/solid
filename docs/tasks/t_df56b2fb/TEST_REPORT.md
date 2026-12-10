# T15b test report (tester, round 0)

Head tested: developer commit 33f9529 plus the tester commit (the new spec and this report).
PR: https://github.com/jwiens-agent/solid/pull/34

## Browsers
Playwright 1.65.2: Chromium 159.0.8154.6, Firefox 159.0 (Linux, Firefox headed under xvfb).

## Commands run (from the repo root)
- `npm ci`, `npm run typecheck && npm run lint && npm test`: clean; 107 vitest files passed (1771 tests).
- `npm run build`: ok.
- `npm run e2e:chromium -- e2e/paste-preview.spec.ts e2e/shared-shortcuts.spec.ts e2e/clipboard.spec.ts`: 16 passed.
- `npm run e2e:chromium` (full): 164 passed.
- `npm run e2e:firefox` (full, default workers): 118 passed, 46 failed. These are sandbox failures
  (page, context or browser closed, or the viewport not visible) across unrelated specs, on a shared
  host with little free memory. Not treated as evidence.
- `npm run e2e:firefox -- --workers=1` (full): 163 passed, 1 failed:
  `clipboard.spec.ts:125` AC3 (T15a), `page.reload: Target page, context or browser has been closed`
  in `load()`. The developer reported the same failure on main in this sandbox. Passes in CI.
- Later in the session Firefox in my sandbox crashed on every run, even the developer's own
  `paste-preview.spec.ts`, so my new spec could not be checked in Firefox locally. CI is the reference.

## Cases
| Case | Result |
|---|---|
| AC1 at-cursor follows snapped cursor, click places, one undo | pass (Chromium; Firefox in CI and `--workers=1` full run) |
| AC2 Esc during at-cursor preview | pass |
| AC3 adjacent sides, Tab cycle, Enter, shared walls internal | pass |
| AC4 click confirms adjacent, Esc cancels | pass |
| AC5 arrows steer ghost, undo refused with message, camera works | pass |
| AC6 rebind `paste.side.next`, no false conflict, shared markers, key search | pass |
| AC7 toolbar buttons, Enter after button click places once | pass |
| AC8 strategy unit tests (`strategies.test.ts`) | pass |
| AC9 PageUp on `nudge.up` and `paste.side.above`, reload, conflict | pass |
| AC10 `Ctrl+Shift+V` during a wall drag | pass |
| AC11 `pointer.preview.test.ts` | pass |
| Tester: Tab/Shift+Tab full six-side cycle, exact left offset (-4), placed room, one undo (`e2e/paste-preview.tester.spec.ts`) | pass in Chromium |
| Tester: Esc cancels adjacent preview, second Esc harmless | pass in Chromium |

## Uncovered criteria
None: AC1 to AC11 each have a test (the developer's specs plus my two added cases).

## CI
The developer's head 33f9529 failed `ci` (run 48659439793): Firefox e2e
`preferences.spec.ts:117` "a new grid size changes the grid and the snap step" threw
"the pointer is not over the ground" (preferences.spec.ts:100); 163 passed, 1 failed. This is not one of the
two known flakes. See the final CI link and verdict in the card.

## Handoff notes
- The handoff is accurate and was followable. The "Firefox needs --workers=1" caveat is real in my sandbox too.
- The handoff lists the known flakes (`smoke.spec.ts:6`, `draw.spec.ts:464`) but not `preferences.spec.ts:117`.

## CI on the tester head (verdict)
Run https://github.com/jwiens-agent/solid/actions/runs/48661292803 on head 6685d87: job `ci` completed, success
(7m16s). Firefox e2e 166 passed, Chrome e2e 166 passed, including both tester cases. The earlier failure
(`preferences.spec.ts:117`, run 48659439793 on 33f9529) did not recur; treated as a flake outside this task.
The final head is this report's commit; its `ci` result is recorded in the card summary.

## Fix round 1 re-test (head 910e5be)

Mutation checks on the strengthened tests (Chromium, `--workers=1`, a temporary untracked config on port 4391). Every mutation was reverted with `git checkout`; no application change is committed.

| # | Mutation | Test | Result |
|---|---|---|---|
| base | none | AC5, AC6 | pass |
| A | `edit.undo` allowed in `pastePreview` mode | AC5 | FAIL: Ctrl+Z ran, message was "Copied" instead of "Finish or cancel the paste first" |
| B | an orbit drag sets the mode to idle | AC5 | FAIL: expected `pastePreview`, got `idle` |
| C | the orbit gesture does nothing | AC5 | FAIL: camera() unchanged after Shift + middle drag |
| D | chip-shared shows only the context, not the other command's name | AC6 | FAIL: expected "Paste side left", got "Shared. Also: Paste preview" |

Notes:
- Mutation A tripped the first (keyboard) refusal check, so it did not isolate the toolbar-click refusal. That check reads the log directly and is non-vacuous (`refused.length > 0` is asserted, and every entry must be ran:false, reason:'mode').
- Chromium sometimes reported "Target crashed" when the machine was short on memory; reruns passed. Not related to the change.
- The always-true assertion is gone, the T15a report has the browser versions and CI link, and OWNER_GUIDE n4 is reworded.
- CI: the exact-head result is in the card summary.
