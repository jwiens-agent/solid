# T24 test report (tester)

Branch `feat/t24-draw-on-ground`, developer head 4b5e20a, PR #33. Run from the repo root.

## Browsers
Chromium 159.0.8154.6, Firefox 159.0 (Playwright 1.65.2; Firefox headed under xvfb).

## Commands and results
| Command | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean (eslint, prettier) |
| `npm test` | 100 files, 1696 tests passed (before my file) |
| `npx vitest run src/prefs/t24.tester.test.ts` | 6 passed |
| `npm run e2e:chromium` | 144 passed |
| `npm run e2e:firefox` | 1st run: 143 passed, 1 failed (`clipboard.spec.ts` AC3, "Target page, context or browser has been closed" at page reload; I was running vitest/tsc at the same time). Test is untouched by T24. Alone it passed 3 of 3; full rerun: 144 passed. Treated as a load flake. |

## Cases (handoff table)
| # | AC | Result |
|---|----|--------|
| 1-6 | AC1 | PASS: `gestures` and `commands` unit tests, plus (round 1) the draft tests in `src/ui/prefs/draft.test.ts` (`chordFromPress(…, 'drawOnGround')` refusals with the exact message, Ctrl+Shift+Left accepted, Alt+Left on Pan names both ids and blocks Save) and the dialog tests in `src/ui/PreferencesDialog.test.tsx` (plain left refusal with no chip, `conflict-pan`/`conflict-drawOnGround` with Save disabled, exact `hint-drawOnGround` text); my independent `src/prefs/t24.tester.test.ts` repeats defaults, refusals (Alt+Middle, Alt+Right, plain Left, with the exact message), acceptance of Ctrl+Shift+Left, `cameraGestureFor` null for drawOnGround, and a serialize/parse rebinding round trip |
| 7-9 | AC2 | PASS: `src/canvas/tools/drawBox.test.ts` |
| 10 | AC3 | PASS in both browsers: `e2e/draw-ground.spec.ts` |
| 11 | AC4 | PASS in both browsers (camera unchanged) |
| 12 | AC5 | PASS in both browsers (capture, save, reload) |
| 13 | AC6 | PASS in both browsers (Ctrl+Z reaches the app) |

Uncovered criteria: none. Alt+Left was not stolen in either browser under the harness; macOS itself (Option+click) was not tested.

## Handoff notes
Handoff was accurate. Port 4173 was free for me, so no config copy was needed.

## CI
Run 48574049931 on head 59fc2dd, job `ci`: FAILED. Only failure: `[firefox] e2e/smoke.spec.ts:6` (cleared WebGL canvas), pixel off by 43 > 2 on the first read (no polling), 143 other Firefox tests passed. T24 does not touch smoke.spec.ts; it passes locally in Firefox 159 and Chromium. That run was a smoke pixel flake. Treated as a flake of that test; the exact-head `ci` result is recorded on the PR (a report cannot link its own head's run). `gh run rerun` is refused for this token, so the next push (this report update) is the re-run. Final CI result is in the card summary.

## Round 1 re-test (head edac327)
| Check | Result |
|---|---|
| Mutation A: remove the drawOnGround check in `chordFromPress` (`draft.ts`) | 2 new tests fail (draft refusal test, dialog plain-left refusal test); reverted |
| Mutation B: GestureRow passes the wrong id to `chordFromPress` | dialog test "a plain left press on Draw box on the ground shows its own refusal and adds no chip" fails; reverted |
| `npx tsc --noEmit`, `npx eslint src/ui`, prettier on docs and src/ui | clean |
| `npx vitest run` (full) | 104 files, 1740 tests passed |
| Targeted `draft.test.ts` + `PreferencesDialog.test.tsx` | 25 passed |
Round 1 CI result is recorded on the PR and in the card summary.
