# T10 test report

Head tested: 034ac6b (developer) plus tester files.

## Commands and results
- `npm ci`, `npm run lint` (incl. prettier), `npx tsc -b`: clean.
- `npx vitest run`: 74 files; the developer's 73 files / 1325 tests plus my 3 new, all pass.
- `npx playwright test --project=chromium` (port 4391 config copy, deleted): 54 pass.
- `xvfb-run -a npx playwright test --project=firefox`: 54 pass.

## Tester cases (all pass)
- `src/canvas/t10.tester.test.ts`: 26 regions (6/12/8); Top = straight down, edge 45 deg, corner isometric; unit directions and point-to-region.
- `e2e/t10.tester.spec.ts` (Chromium + Firefox): bad-args for zero/NaN/string/array/missing direction leave camera unchanged; setOrientation to top ends straight down; keys `v t`, `v h` change the view.

## Acceptance coverage (handoff table verified)
1-7 are each covered by the developer's e2e/view.spec.ts, e2e/preferences.spec.ts and unit tests, all passing in both browsers; my cases add independent checks for 1 and 7. No uncovered criteria. I did not independently re-author the Preferences/gesture e2e (criteria 3-6); I relied on the developer's passing specs.

## Handoff notes
Handoff matched reality (counts 73/1325, 51 e2e per browser; now 54 with mine). Port 4173 workaround was not needed to be different. Chrome-channel project not run.

## CI (head 907ae3e, run 48415884125): FAILED
Check `ci` / job "e2e (Firefox, headed under xvfb)": 1 failed, 53 passed.
`e2e/smoke.spec.ts:6 loads, shows the layout and a cleared WebGL canvas` (firefox):
`expect(Math.abs(channel - BACKGROUND[i])).toBeLessThanOrEqual(2)` Expected <= 2, Received 43.
The centre pixel of the canvas was not the background colour. Locally this passes (15/15 repeats in Firefox under xvfb), so it is intermittent or CI-only. smoke.spec.ts is unchanged from main, so the likely cause is T10's new render path (orbit-cube pass / animation loop) leaving the drawing buffer in a different state when the test calls readPixels. The workflow could not be re-run by me (token lacks permission), and I may not push empty commits.

## Round 1 (fix round, head a350501)

I added no new test files: the developer's round-1 tests cover each architect item, so I re-ran them and checked they bite.

| Case | Result |
|---|---|
| `npm run lint` (eslint + prettier) | pass |
| `npx tsc -b` | pass |
| `npx vitest run` | pass, 74 files, 1343 tests |
| `playwright test --project=chromium` (port 4391 config, deleted afterwards) | pass, 55 |
| `xvfb-run -a playwright test --project=firefox` | pass, 55 |
| Mutation: remove `track(e, r)` from `onUp` in `Viewport.tsx` | the T9 test "a release at a different spot with no move in between tracks the release point (T9)" fails, as the handoff requires. Source restored. |

Acceptance criteria 1-7 all map to the tests in the handoff table; none are uncovered. Items 1-9 map to the "Fix round 1: added cases" table, and every row ran green.

Notes:
- PR body line 52 still says the label text is "checked only by the geometry test and by eye, not pixel by pixel". This is now a disclosure that pixels are untested, not the removed "Labels are checked by eye" claim. I did not block on it.
- The handoff is accurate. Its counts (74 files, 1343 tests, 55+55) matched.
