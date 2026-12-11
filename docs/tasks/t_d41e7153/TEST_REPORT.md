# T18 TEST_REPORT (round 2, head 6fce02f + tester commit)

Browsers: Playwright 1.65.2 (Chromium with SwiftShader, Firefox under Xvfb). Browser builds: Chromium 159.0.8154.6, Firefox 159.0 (Playwright 1.65.2 bundles). The `chrome` project (real Chrome) ran report-only in CI.

## Cases
| # | Case | Result |
|---|---|---|
| 1 | Fixture 50 rooms, 210 partnered surfaces (AC3) | PASS |
| 2 | Orbit/pan, report only (owner decision B) | PASS (not gated) |
| 3 | Surface drag p95 <= 8 ms, one push, undo. A drag move only moves plain preview boxes; nothing derives a preview model on a move (pushFace derives the stored model, a memo hit), so the time measures what a drag move does. Test renamed accordingly. | PASS |
| 4 | 20 nudges p95 <= 8 ms, 1 undo each | PASS on re-run (see stalls) |
| 5 | Ghost of 10 rooms p95 <= 8 ms | PASS |
| 6 | 2-room control, report only | PASS |
| 7 | CI mode: report only for orbit; correctness still runs | covered by CI run |

## My measurements (sandbox, median / p95 ms)
Chromium run A / B: drag 0.4/0.9, 0.3/1.7; nudge 2.0/9.0 (FAIL once, max 69.1, passed on retry 1.6/4.0), 2.0/2.9; ghost 0.9/2.4, 0.8/4.6; orbit 83.3/100, 83.3/100; pan p95 116.7, 100; control 2 rooms p95 100, 83.3.
Firefox run A / B: drag 0/2, 1/1; nudge 3/63 (FAIL, events 74/63 ms), 2/6; ghost 1/3, 1/3; orbit 78.5/103.6, 17.5/84.5; pan p95 3144 (host stall), 83.3; control p95 73.8, 48.5.
Developer's numbers: drag/nudge/ghost p95 <= 8 ms, orbit 50-74 ms p95; mine are similar for gated metrics; orbit is higher on this loaded host and the control is as slow (sandbox floor).

Per the PM rule, the two nudge failures were isolated host stalls (1-2 events of 60-75 ms, median 2-3 ms), did not repeat in the re-run (pass) and are reported, not rejected.

## Commands
- node scripts/make-fixture-50.mjs --check: ok
- npx playwright test e2e/perf.spec.ts --project=chromium --retries=1 (x2); npm run e2e:firefox -- e2e/perf.spec.ts (x2)
- npx tsc -b, npm run lint, npx vitest run: full vitest suite passed. prettier --check . warns only on the gitignored local playwright.local.config.ts (not in the repo).
- npx playwright test --project=chromium --retries=1: 171 passed.

## Criteria
AC1 (drag, nudge, ghost <= 8 ms): covered; orbit frame interval no longer gated by owner decision B. AC2 (CI report-only): covered by perf.spec.ts CI mode, see CI below. AC3: covered. AC4: owner's walk, T19. Uncovered: none.

## Handoff notes
Orbit item resolved by decision B. Nudge gate remains sensitive to single host stalls (n=20 so two slow events fail it).

## CI
The `ci` job passed at 38c8f8d (run 48701974674). The exact-head run for the final head is linked on the PR.
