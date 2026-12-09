# T9 test report (tester), round 1

PR #18, developer fix head 0d53a04 (architect "Required changes" 1-5). Tester file added: `src/canvas/t9.round1.tester.test.ts` (plus round 0's `src/canvas/t9.tester.test.ts`).

## Environment
- Sandbox: Linux (docker), Node v26.13.1, Playwright 1.65.2.
- Chromium 159.0.8154.6 (WebGL: SwiftShader). Firefox 159.0 (WebGL: llvmpipe).
- **Firefox ran headed under Xvfb** (`xvfb-run -a npx playwright test --project=firefox`), as the config requires.
- Port 4173 is held by a stale `vite preview` from another worktree (InterPoint t_3a6c6a53, not mine, left alone). `playwright.config.ts` uses `--strictPort`, so locally I ran e2e through an untracked copy of the config with port 4199 (deleted afterwards, not committed). The config itself was not changed.

## Commands and results
- `npx tsc -b && npm run lint`: clean.
- `npm test` (before my file): all test files passed, 0 failures.
- `npx vitest run src/canvas/t9.round1.tester.test.ts`: all pass.
- e2e, whole suite (navigation, smoke, prefs, commands): Chromium 18 passed, Firefox (headed, Xvfb) 18 passed.
- Mutations (each restored afterwards, `git status` clean):
  - frameBounds fit to vertical FOV only: my aspect 0.25, 0.5 and "narrow sits further back" cases fail.
  - face items use the room box: all six face-pivot cases fail.
  - ground resolver not snapping: my (a) and (c) cases fail.
  - `scene.add(...)` of the grid line commented out (renderer.ts:132): e2e "the grid is drawn at the project grid size (AC5)" fails in Chromium; the other 6 navigation tests pass.

## Cases (my tests, independent of the developer's)
| # | Case | Result |
|---|------|--------|
| 1 | Item 1: top/bottom/east/west/north/south face of a 4x4x3 room pivots on that face's centre (top = (2,2,3)) | pass |
| 2 | Item 1: room item gives room centre; mixed room + face on different rooms gives the union centre | pass |
| 3 | Item 1: selection naming a missing room falls back to model centre, then origin; empty gives null bounds | pass |
| 4 | Item 3: 44x4x3 m box, aspects 0.25, 0.5, 1, 2, 3: all 8 corners inside NDC x and y | pass |
| 5 | Item 3: narrow viewport frames further back than a wide one | pass |
| 6 | Item 2(a): snap on, `createGroundResolver` result equals `PointerTracker.current()`, on the grid | pass |
| 7 | Item 2(b): snap off, both equal, off the grid | pass |
| 8 | Item 2(c): stationary cursor, `current()` follows pan, zoom, gridSize change and snap toggle with no move; equals a fresh resolve | pass |
| 9 | Tracker with no position or cleared gives null; a sky miss gives null | pass |
| 10 | Item 4: e2e has no `waitForTimeout`; AC5 pixel check; AC6 polled idle check (developer's `e2e/navigation.spec.ts`), Chromium and Firefox | pass |
| 11 | Round 0 cases 1-14 (`t9.tester.test.ts`) | pass |

## Acceptance criteria
AC1 e2e + unit; AC2 unit (pivot, incl. faces); AC3 e2e rebinding; AC4 unit + e2e click vs drag; AC5 unit + e2e grid size and pixel check (fails without the grid); AC6 manual-scheduler unit test + polled e2e frame count. Architect items 1-5 each covered. No uncovered criterion.

## Handoff notes
- The handoff is followable. Item 11 is out of numeric order in its table (harmless). The "Escape-equivalent: alt-tab" line is garbled but harmless.
- The developer's commit has `[skip ci]` as designed; CI ran on my push.

## CI
CI run for commit 515fbc6, an earlier commit and not the final PR tip (the exact-tip run URL is in the PR handoff comment and the card metadata). Check `ci` passed on head 515fbc6 (developer 0d53a04 + my tests and report): https://github.com/jwiens-agent/solid/actions/runs/48221566489 (2m1s). Steps lint, unit tests, e2e Firefox (headed under xvfb) and e2e Chrome all succeeded; "Install Firefox (cache miss)" and the report upload were skipped. This report was then updated with the link only (docs-only commit); the CI run of that commit is checked before the verdict.

## Round 2 (tester, base 6b978f2)

| Case | Result |
|------|--------|
| 12 press/release with no prior move; captured drag ending outside; move back inside (`Viewport.test.tsx`) | pass |
| 13 zoom extents 1,200 m at aspect 0.5, smooth zoom-in, zoom-out unchanged (`commands.test.ts`) | pass |
| Existing clamp/camera tests (normal range) | pass |

Commands: `npx tsc -b`, `npm run lint`, `npx prettier --check .`, `npm test` (52 files, 0 failures).
Mutation re-check by the tester: restoring the round-1 `camera.ts` and `Viewport.tsx` makes 5 of the new tests fail; restored afterwards.
Acceptance criteria 1–6 and R4.1, R4.3, R4.5 are each covered by at least one case. Not run locally: e2e (left to CI).
Handoff: clear and followable. Test 11 is listed before 9 in the table, which is harmless.
CI: the exact-tip run URL is in the PR comment and card metadata, not in this file. The earlier link in this report is the 515fbc6 run.
