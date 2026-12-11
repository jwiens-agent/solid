# T27 test report (tester)

Branch `feat/t27-prefs-keep-overrides`, PR #38. Developer head 663de66.

## Browsers (Playwright 1.65.2)
- Chromium: Chrome for Testing 159.0.8154.6 (build 1255)
- Firefox: 159.0 (build 1572), headed

## Cases (`src/prefs/t27.tester.test.ts`, independent of the developer's tests)
| Case | AC | Result |
| --- | --- | --- |
| orbit / pan / zoom on Alt+Left: kept, `drawOnGround: []`, one message | 1 | pass |
| other overrides kept alongside | 1 | pass |
| two camera gestures on one chord: `{}`, T21 message | 2 | pass |
| stored drawOnGround `Shift+Left` vs pan `Shift+Left`: `{}`, T21 message | 2 | pass |
| camera conflict plus default hit: `{}`, T21 message | 2 | pass |
| stored drawOnGround `Alt+Left` with orbit `Alt+Left`: T21 rule | 2 | pass |
| no conflict; explicit `drawOnGround: []`; empty gestures: no problem | 3 | pass |
| serialize writes `drawOnGround: []`, reparse same and silent | 4 | pass |
| `loadPrefs`: zero `setItem`, only `solid.prefs.v1` read | 5, 7 | pass |
| e2e (developer's `e2e/prefs.spec.ts`, both browsers): message, dialog chips, Alt+left drag (one drag, then poll the view direction only) orbits; no box: room count unchanged, no `room.drawBox` mouse log, `drawPreview()` = `{ phase: 'idle', preview: false }`, no `height-prompt`; reload silent, keymap untouched | 6, 7 | pass (chromium re-run after fix round 1; mutation below) |

## Commands
- `npm ci`, `npx playwright install firefox chromium`
- `npm run typecheck`, `npm run lint`: pass
- `npm test --silent`: 107 files before my file, all pass (1781 tests); my file adds 13, pass
- `npm run e2e:chromium -- e2e/prefs.spec.ts`: 10 passed
- `npm run e2e:firefox -- e2e/prefs.spec.ts`: 10 passed

## Mutations (each applied then reverted; `git status` clean afterwards)
| Mutation | Result |
| --- | --- |
| `schema.ts`: `if (false && hit && rescued?.ok)` (fallback removed) | unit: 12 fail (AC1 x4, AC4, AC5 in developer's file; 7 in mine); chromium e2e AC6 test fails (status text) |
| `gestures.ts`: delete the `hasOwnProperty` line (applied too broadly) | 3 fail: AC2 stored-drawOnGround cases (developer's and mine) |
| `gestures.ts`: delete the two gate lines (`gestureConflictMessage`, `finishOverrides` check) | no failure: equivalent mutant, `schema.ts` still checks `rescued?.ok` |
| `schema.ts`: `hit && rescued` (drop `.ok`) | no failure: equivalent mutant, the helper already guarantees ok |
| `pointer.ts` (fix round 1): `this.sendDown(now.down)` before `startGesture` in the pending branch of `pointerMove` | chromium e2e AC6 test now fails (`drawPreview()` not idle); the old test passed with it. Reverted, clean. |

The two surviving mutants are redundant guards; behaviour is the same, so no test can tell them apart.

## Coverage
AC1-AC7 each have at least one test. Nothing uncovered.

## Handoff notes
Followable as written. Port 4173 was free for me. The handoff's "Dialog step 4 needed no change" matches the diff (no dialog files touched).
Outside the Files list: README.md (one sentence), docs/tasks; both acceptable.

## CI
See the verdict comment on the card for the run link.

## Round 1 re-test (tester, t_5120b379)

- Head under test: d3ad0d6. AC6 e2e now drags once, polls only `viewDir`, then asserts `drawPreview()` equals `{phase:'idle',preview:false}`, `height-prompt` count 0, room count and log checks.
- Mutant: `this.sendDown(now.down);` inserted before `startGesture` in `pointerMove` (src/canvas/pointer.ts line 290), Chromium, `npx playwright test e2e/prefs.spec.ts --project=chromium -g AC6`: AC6 test FAILED at the drawPreview assertion (`phase` "down", expected "idle"); other 4 matching tests passed. Reverted (`git checkout`), tree clean.
- Unmutated: `npx playwright test e2e/prefs.spec.ts --project=chromium` 10 passed; `npm test` 108 files / 1794 tests passed; tsc and eslint no output.
- Firefox not run locally; CI covers the `ci` job.
