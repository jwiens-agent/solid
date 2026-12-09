# T9 test report (tester)

PR #18, developer head 3ae608b.

## Commands
- `npx tsc -b && npm run lint`: clean.
- `npm test`: 49 files passed, 941 tests, 0 failures (developer's head, before my file).
- `npx vitest run src/canvas/t9.tester.test.ts`: 14 passed (my file `src/canvas/t9.tester.test.ts`).
- Mutation: changing the pointer drag threshold check to `< 0` makes my "click within threshold" case fail; restored afterwards.
- `npm run e2e:chromium` / `e2e:firefox` locally: NOT RUN. Port 4173 was held by a stale `vite preview` from another card's worktree (InterPoint t_3a6c6a53), and playwright.config.ts uses `--strictPort` with `reuseExistingServer: false`. I did not kill it. E2E evidence is the CI run (Firefox and Chrome steps), see below.

## Cases
| # | Case | Result |
|---|------|--------|
| 1 | Pan keeps direction and distance, moves target (unit) | pass |
| 2 | Orbit about an off-origin pivot keeps pivot distance, changes direction | pass |
| 3 | Orbit never passes the poles (huge drags) | pass |
| 4 | Zoom keeps direction, clamps to min/max, ignores NaN/negative/zero-height input without state change | pass |
| 5 | onChange notifies and unsubscribes | pass |
| 6 | Pivot: selection box over model box; fresh object; stale selection falls back to model | pass |
| 7 | snapPoint snaps, returns a copy, honours snap=false and bad grid sizes | pass |
| 8 | Left gesture within 4 px is a tool click, camera unmoved | pass |
| 9 | Left gesture beyond 4 px pans, tool gets nothing | pass |
| 10 | Unbound plain left/right reach the tool, never the camera | pass |
| 11 | Middle gesture starts at once; second pointer refused | pass |
| 12 | cancel() ends gestures and cancels a tool press | pass |
| 13 | Tools disabled (paste preview): no tool events, gestures still work | pass |
| 14 | Wheel zoom direction, line mode, zero/NaN ignored | pass |
| e2e | AC1, AC3, AC4, AC5 grid size, AC6 render-on-demand (developer's `e2e/navigation.spec.ts`) | via CI only |

## Acceptance criteria
AC1 e2e + unit; AC2 unit (pivot); AC3 e2e (developer's); AC4 unit (mine) + e2e; AC5 unit + e2e; AC6 developer's renderer unit test and e2e frame counter. No uncovered criterion.

## Handoff notes
- The handoff is followable. "Press Escape-equivalent: alt-tab" line is garbled but harmless.
- No CI ran on the developer's commits (as expected); the CI result below comes from my push.
