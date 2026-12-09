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
