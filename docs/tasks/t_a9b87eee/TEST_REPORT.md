# T34 TEST_REPORT (tester, round 1)

Branch `feat/t34-room-drag`, developer head `41ddb1c`, draft PR #50.
Scratch copy: fresh `git clone` of the branch under `~/scratch/<card>/s2`, `node_modules` linked from the card worktree.

## Local results (sandbox, Playwright 1.65.2, Chromium build 1255; Firefox not run: it cannot render here, CI covers it)

| Case | Result |
|---|---|
| Full unit suite `npx vitest run --maxWorkers=1` (developer head) | PASS, 132 files, 2160 tests |
| My unit tests `straightOn.tester.test.ts` (6) and `roomDrag.tester.test.ts` (11) | PASS |
| Random test `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts` (has `roomMove` op) | PASS, 1001 tests |
| e2e `room-drag.spec.ts` (developer, 8) Chromium | PASS |
| e2e `room-drag.tester.spec.ts` (mine, 6) Chromium | PASS |
| e2e `selection.spec.ts` (8), `ortho.spec.ts` (13), `grid-snap.spec.ts` (4) Chromium | PASS (AC6) |
| `npm run typecheck`, `eslint src e2e`, `prettier --check`, `vite build` | clean |

### Real-browser checks (Chromium, perspective and orthographic)
- Top, front, right (developer spec) and bottom, back, left (mine): the room moves only in the two axes across the view, the lowest corner lands on grid lines, size unchanged, one `Ctrl+Z` restores.
- Oblique (`view.home`, `straightOn` probe null): no move; one drag gives exactly one notice and the status bar text; a second drag gives exactly one more; a plain click gives none.
- Q22: press-drag on an unselected room does not move it in top, front and right, both projections.
- Esc, two-room drag and surface drag in an oblique view: covered by the developer spec, passing.

### Mutation checks (`docs/tasks/t_a9b87eee/tester/run-mutations.sh`, each restored after)
| Mutation | Result |
|---|---|
| Tolerance 1 to 2 degrees | caught: 6 failures (dev "1.1 degrees gives null", my edge tests, roomDrag 1.5 degree case) |
| Inverted tolerance check | caught: 25 failures |
| View-axis component left in the delta (snapped) | caught: dev top-view roomDrag test, my front and right tests |
| Each room snaps its own corner, one `room.move` per room | caught: dev shared-wall test, my two shared-wall tests |

Note: the developer's shared-wall test (rooms at 0.3 and 4.3, width 4) would pass under a looser "per-room snap" mutation that keeps one delta; and with equal corner fractions per-room snapping gives the same answer. My test uses widths and positions with different fractions (0.3 and 4.7, width 4.4) so per-room snapping breaks the wall.

## Exact-head CI
See the section appended below once the run has finished.

## Acceptance criteria coverage
1. straightOn: dev `straightOn.test.ts` plus mine (edges 1.0, 1.01, 2). Covered.
2. roomDrag: dev `roomDrag.test.ts` plus mine (front/right, snap off, 4 px, 0.9/1.5, once per drag, Q22, shared wall). Covered.
3. `room.move`: dev `move.test.ts`; also exercised by the random test. Covered.
4. Random test at 500 seeds: PASS.
5. e2e both projections: covered (dev 8 plus mine 6). Firefox only via CI.
6. T30 and Phase 1 select tests: selection, ortho, grid-snap specs and the full unit suite pass.
No uncovered criteria.

## Handoff notes
- The handoff says `npm ci` in the scratch copy; I linked the existing `node_modules` instead (same lockfile, no change).
- Running `ortho.spec.ts` rewrites `docs/tasks/t_ec85122e/*.png` (tracked screenshots); I restored them and did not commit them.
- A click on an already selected room descends to its surface (T30), so a tester drag test must re-pick the room first; this is expected, not a bug.
