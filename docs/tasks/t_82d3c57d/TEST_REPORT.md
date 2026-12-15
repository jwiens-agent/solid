# T32 TEST_REPORT (tester)

Head under test: e8f627a (developer) + tester commit (test file and this report). PR #47, branch `wt/t_82d3c57d`.

## Local (sandbox, fresh clone under $HOME/scratch; Chromium via Playwright 1.65.2; Firefox not run: it cannot render here)

| Command | Result |
| --- | --- |
| `npm run typecheck` | clean |
| `npx eslint . --ignore-pattern '.worktrees/**'`, `npx prettier --check .` | clean |
| `npm test` (full unit suite, before my file) | 119 files pass, 0 fail |
| `npx vite build` | ok |
| `npx playwright test e2e/<spec> --project=chromium` for grid-snap, edit-surface, keyboard, commands | 4, 8, 9, 2 passed |
| `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts` | 1001 passed |

Note: a stale `vite preview` on port 4173 from an earlier card blocked Playwright (`reuseExistingServer: false`); I stopped it and reran.

## Tester cases (`src/model/gridSnap.tester.test.ts`), all pass

1. On-grid values 1e-7 off move a full step both ways; IP and SI; negative coordinates (AC1).
2. Off-grid goes to first line beyond; Shift count 10 on SI and IP (AC1).
3. Results rounded to 1e-6, nearestGridLine ties/negatives, zero grid throws (AC1).
4. Group delta and nudge delta use the group's lowest corner, not each room's (AC2, Q21); snap off gives raw delta.
5. snapRoomsToGrid on two touching off-grid rooms: all faces on lines, wall still shared, invariants empty (AC3).

## Mutation checks (each reverted afterwards)

| Mutation | Result |
| --- | --- |
| `nextGridLine` on-grid branch `n + dir` -> `n` ("at or beyond", an on-grid value does not move) | caught: 4 gridSnap.test.ts failures, 25 failures in model+features overall |
| `nudgeGroupDelta` uses the last room's corner instead of the group's lowest | caught: gridLines.test.ts, gridSnap.test.ts and many random-test seeds fail (36) |
| `pushFaceTo` moves only the selected room's side of a shared wall | caught: commands.test.ts and gridSnap.test.ts shared-wall tests, 10 random seeds (15 failures) |

## Acceptance criteria coverage

AC1 gridSnap.test.ts + tester test. AC2 gridLines.test.ts, commands.test.ts, tester test (room part). AC3 gridSnap/commands.test.ts. AC4 gridSnap/commands.test.ts (default table, conflict, reserved chord, override kept). AC5 p2.random.test.ts (50 seeds x 40 steps x R3 and ST1; 500 seeds also passed). AC6 e2e/grid-snap.spec.ts (Chromium 4/4; Firefox via CI). Uncovered: none. Build step 5 (surface drag ends on a line) is unit-tested in gridSnap.test.ts and in e2e 3.

## Handoff notes

Followable as written. The handoff says `npm ci`; that was run in my scratch clone only. No Phase 1 specs edited (confirmed in diff list).

## Exact-head CI

Round 1, head e8f627a: run 49463922042 failed (8m55s): inspector.spec.ts AC4/AC7, inspector.tester.spec.ts AC7, perf.spec.ts 20-nudges, in Chromium and Firefox. Cause: nudge now ends on grid lines (D56).

Round 2, head 2d230a1 (developer fixed the four expectations under D68.2; I reviewed the e2e diff and no unrelated assertion was weakened): run 49465976021, job `ci` completed success in 7m18s (under the 8.5 min budget), Chromium and Firefox. All four previously failing tests pass in CI. The final head, which adds only this report, is checked in the card handoff.
