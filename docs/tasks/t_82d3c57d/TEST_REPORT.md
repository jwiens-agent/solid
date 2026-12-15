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

## Round 1

Developer head 8061b18. Local checks ran in a fresh clone under `$HOME/scratch` (the sandbox could not extract `npm ci` there because of memory, so `node_modules` was a symlink to the worktree's install; the lockfiles are identical).

### Local
- New tester file `src/features/gridSnap/t32.round1.tester.test.ts` (15 tests): the architect's three probes through the registered `selection.snapToGrid` command in every selection order (6 for the chain, 2 for the overlap case, 6 for the SI closet), plus a model-level check that `snapRoomsToGrid` gives one result for every order. Each checks planes, partners, notices, undo depth and a no-op second run. All pass.
  - Chain 1 m: A [0,5], B [5,6], C [6,7]; partners A:east-B:west and B:east-C:west; no notice; undo depth 1; second run no-op. Same for all 6 orders.
  - Overlap: A x[0,5] y[1,3], B x[5,6] y[1,2]; A:east-B:west kept; no notice; undo 1; no-op. Orders A,B and B,A.
  - Closet 0.5 m: A [0,3], B [3,3.5], C [3.5,6.5]; both walls shared; no notice; undo 1; no-op. All 6 orders.
- Full unit suite: 121 files, 2044 tests pass (developer's 2029 + my 15). The first full run had one failure in the older `src/round1.tester.test.ts` (keymap import-type check); it passed alone and on the rerun, so I treat it as load flakiness under the sandbox's memory pressure.
- `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts`: 1001 tests pass.
- `npm run lint` pieces: eslint clean; prettier clean after formatting my new file. `npm run build` succeeds.
- Typecheck (`tsc -b`) could not run locally: the process is killed (exit 137) by sandbox memory, even with a smaller heap. CI's typecheck step is the evidence for it.
- `npx playwright test --project=chromium e2e/grid-snap.spec.ts --workers=1`: 4 pass. Chromium crashed ("Target crashed") on several runs from memory pressure, then ran clean; the crashes are environmental.

### Mutation checks (each reverted)
1. Targets and partner sets read from the partly updated model, room by room: 19 tests fail, including the developer's chain (4 orders), overlap (2) and closet (C,B,A) regressions and 17 of mine (every non-trivial order). The regressions catch it.
2. A selected room named as a blocker (every moved room added to `blockedBy`): 28 tests fail, including all the developer's no-notice regressions and the "no notice" assertions in mine.
3. e2e starts on-grid (`g2 = g`): `e2e/grid-snap.spec.ts:88` fails at line 106 with "precondition: x=0.3048 must be off the grid".

### Criteria
- Change 1 (D58, AC3, Q25, order independence, one undo step, second run no-op, Q25 unselected-blocker test still passes): covered, passes.
- Change 2 (AC6 e2e genuinely off-grid, precondition asserted, exact next line after one real press): covered, passes. OWNER_GUIDE.md:13 and :33 read correctly in the diff.
- Uncovered criteria: none.

### Notes on the handoff
- The developer's job notes say the e2e uses a snap-off nudge plus a grid change to 0.5 m; confirmed. The corner at 0.3048 is off a 0.5 m grid, which depends on the default imperial-derived step; if the default grid ever becomes a multiple of 0.5 the precondition would (correctly) fail loudly.
- CI run time was over the 8.5 min budget on the developer's run (8 min 50 s); see below for mine.

### CI
Exact-head CI on e703c82 (developer 8061b18 plus my tests and report): run 49473716663, job `ci` completed success in 7 min 07 s (under the 8.5 min budget), Chromium and Firefox. A later report-only commit adds only this paragraph; its own CI run result is quoted in the kanban handoff.

## Round 2

Developer head 21aee62 (PR #47). Local checks ran in a fresh clone under `$HOME/scratch` (`node_modules` symlinked to the worktree's install; lockfiles identical).

### Local
New tester file `src/features/gridSnap/t32.round2.tester.test.ts` (19 tests): the architect's three table cases plus the three round-0 cases through the registered `selection.snapToGrid`, in every selection order (F1 has one order, Q25 and thin room two, chain and closet six, overlap two). Each asserts planes, partners, notice text, undo depth 1, a no-op second run (same model object, undo still 1) and no surface-invariant errors. All pass.

| Case | Order | Planes | Partners | Notice | Undo | Expected? |
|---|---|---|---|---|---|---|
| F1 (A selected only; C x[2.7,4] y[4.4,6.4] unselected) | A | A x[1,3] y[0,4]; C unchanged | none | none | 1 | yes |
| Q25 (A,B selected; Thin unselected) | A,B and B,A | A[0,4.8] B[4.8,5.8] Thin[5.8,6.8] | A:east-B:west, B:east-Thin:west | exactly "Snap to grid: Thin stopped a face short of its grid line (a room keeps at least one grid step)." (once) | 1 | yes |
| Thin room A[0.1,0.3], B[0.3,2.1] | A,B and B,A | A[0,1] B[1,2] | A:east-B:west | none | 1 | yes |
| Round 0 chain 1 m | all 6 | A[0,5] B[5,6] C[6,7] | A-B, B-C | none | 1 | yes |
| Round 0 overlap | A,B and B,A | A x[0,5] y[1,3]; B x[5,6] y[1,2] | A:east-B:west | none | 1 | yes |
| Round 0 closet 0.5 m | all 6 | A[0,3] B[3,3.5] C[3.5,6.5] | A-B, B-C | none | 1 | yes |

Commands and results:
- `npx vitest run src/features/gridSnap`: 3 files, 62 tests pass (developer's 6 new round-2 tests, round-0 and round-1 tests, my 19).
- `npx vitest run --maxWorkers=2` (full): 122 files, 2069 tests. The first run had 2 failures in `src/scaffold.tester.test.ts` and two workers killed by SIGKILL (`ops.surfaces.test.ts`, `t7.tester.test.ts`); all four files pass alone (15, 17, 25 tests, plus `ops.test.ts` 46). Cause: sandbox memory, not the code.
- `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts`: 1001 tests pass.
- `npx eslint src/features/gridSnap src/model`: clean. `npx prettier --check src/features/gridSnap src/model`: clean. `npm run build`: succeeds.
- `npx tsc -b` was killed by sandbox memory (as in round 1); CI's typecheck step is the evidence.
- pushFace's own tests: `git diff origin/main -- src/model/ops*.test.ts` is empty (untouched); `ops.test.ts` 46 and `ops.surfaces.test.ts` 17 pass.
- Chromium per file, `--workers=1`: grid-snap 4 pass, inspector 8 pass, edit-surface 8 pass, perf 5 pass. The first pass had "Target crashed" in grid-snap, inspector and perf (sandbox memory); each passed on rerun (grid-snap twice, inspector twice, perf once; a second perf rerun produced no result line and I did not chase it). Firefox is closed through exact-head CI.

### Mutation checks (each reverted with `git checkout`)
1. Move with pushFace's re-derived set (`pushFace` on the representative face instead of `pushMembers` with the original set): F1 fails in the developer's `commands.test.ts` and in my F1 test (the only failures in the gridSnap folder).
2. Restore the `members[0]` fallback in the notice: Q25 fails in both orders in the developer's test and in mine (4 failures, nothing else).
3. Resolve targets per face (set key made unique per face): NOT caught. The thin-room tests still pass because the R5.9 clamp stops the second face from moving back. Removing only the resolution-time thin-room rule (the part that gives the shared plane one target): 10 tests fail, including both thin-room tests (developer's and mine) and both overlap cases. So the thin-room test guards the thin rule at resolution, but there is no test that fails on per-face keys alone. Not a defect in the result (behaviour is correct for every case in the table); noted as a coverage gap.

### Criteria
- R1 original partner sets only (F1): covered, passes. R2 one target per plane, exact Q25 notice, thin room, one undo, second run no-op, both orders: covered, passes. Round-0 regressions and permutation tests: pass. Uncovered criteria: none.

### Notes on the handoff
Followable as written. The handoff table says the Q25 partners include B:east-Thin:west; confirmed. Thin ends at [5.8,6.8] (its east face keeps 6.8).

### Merge of main (T33)
T33 (PR #48) merged into main as a949186 during this round. I merged origin/main into the branch (normal merge, no conflicts, no package changes). On the merged tree: full unit suite 127 files, 2119 tests pass; `npm run build` ok; Chromium `e2e/grid-snap.spec.ts` 4 pass and `e2e/ortho.tester.spec.ts` (1280 px toolbar fit with the Snap selection to grid button) 1 pass. (An earlier batch run left a stale preview server on port 4173; I stopped it and the specs ran clean.)

## Round 3

Tested head 5c71838 (developer) in a fresh clone under `$HOME/scratch/t_206bb236` (node_modules copied from the worktree). Tests: `src/features/gridSnap/t32.round3.tester.test.ts` (9 cases x orders, run through `registry.run('selection.snapToGrid')`; planes, exact notice, undo depth, second run no-op, surface invariants).

### Local results against the architect's Required column
| Case | Order | Result | Required | Pass |
|---|---|---|---|---|
| S1 (F1) A:east, A:north | both orders | A x[0.6,3] y[0,4]; C x[2.7,4] y[4.4,6.4] (toEqual to original); no notice; undo 1; 2nd run no-op | same, C unchanged | pass |
| S2 (Q25 one face) A:east | – | unchanged; notice names Thin only; undo 0; no-op | same | pass |
| S2b (extra) Thin:west, A min-size unselected, would grow | – | unchanged; no notice; undo 0 | A not named (condition a) | pass |
| S3 (Q25 two faces) A:east, B:east | both orders | A x[0,4.8], B x[4.8,5.8], Thin x[5.8,6.8]; notice "Thin stopped a face short of its grid line (a room keeps at least one grid step)." (Thin only); undo 1; no-op | same | pass |
| Dedupe A:east + B:west (extra) | both orders | one move, plane 5 for both; no notice; undo 1 | one set = one move | pass |
| Room cases F1, Q25, thin room, r0 chain, overlap, closet, every order | | unchanged, pass in `t32.round1/2.tester.test.ts` and developer's `t32.round3.surfaces.test.ts` | | pass |

### Commands (local)
- `npx vitest run src/features/gridSnap`: 5 files, 76 tests pass.
- `npx vitest run` (full): 129 files, 2134 tests pass.
- `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts`: 1001 tests pass.
- `npm run typecheck` (tsc -b): clean. `npx eslint . --ignore-pattern '.worktrees/**'` and `npx prettier --check .`: clean. `npm run build`: ok.
- `npx playwright test e2e/grid-snap.spec.ts --project=chromium`: 4 passed.
- pushFace unchanged: `git diff 259ddc4 HEAD -- src/model/ops.ts` is empty (round 3 does not touch ops.ts or its tests). `grep -rn pushFaceTo src`: no hits.

### Mutation checks (each reverted; scratch copy only)
1. Surface partner sets derived from the edited model (`partnerSet(deriveSurfaces(m), ...)` at move time): S1 fails in both orders and the "C untouched" test (3 failures).
2. Drop condition (a) (growing face skipped): first run did NOT fail with the architect's S2, because A is selected on that axis so (c) already excludes it. I added S2b (unselected min-size room whose face would grow); with (a) dropped S2b fails. So S2 alone does not pin (a); S2b does.
3. Drop condition (c) (selected on axis): S3 fails in both orders (2 failures).
4. Order-dependent application (input order, one pass): S3 A:east,B:east fails while B:east,A:east passes, i.e. the two orders differ. With reversed sorted order, both S3 orders fail.

### Criteria
Every Required item (1 shared planner, 2 notice rule, 3 regressions) is covered by at least one test. Uncovered: none. The thin-room rule for surfaces is not tested (not required).

### Handoff notes
Followable. Docs claims in OWNER_GUIDE and GUIDE_NOTES about original sets and the notice match behaviour.
