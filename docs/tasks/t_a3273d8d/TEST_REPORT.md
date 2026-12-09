# T7 test report (tester)

PR #16, head under test e0090f1 (developer) plus `src/model/t7.tester.test.ts` (25 cases). No application code changed.

## Commands
- `npx vitest run src/model` -> 10 files pass (developer's 229 + my 25).
- `npx vitest run` (full) -> 35 files pass; `src/core/t2.tester.test.ts` fails to load with `ENOENT /tmp/.../client/...`. `/tmp` is a 512M tmpfs, 100% full in this sandbox: environment, not code (as the handoff says). Rely on CI for the clean full-suite result.
- `npm run lint`, `npm run typecheck`: clean.
- Mutation checks (reverted afterwards): removing the partner traversal in `pushFace` -> 4 of my tests fail; removing the clamp line -> 4 fail.

## Cases (all pass)
| AC | Tests |
|---|---|
| 1 | six faces grow, shrink, bottom changes base+height |
| 2 | F1 shared wall; three rooms in a row (push and pull); override internal alone, override external still moves partner |
| 3 | clamp to one step (1 m and 0.3048 m grids, height); shared move clamps the neighbour |
| 4 | `snapValue` on/off; `snapPushDistance` lands on absolute grid, off = identity |
| 5 | duplicate: new ids, " copy", overrides copied (not shared), x/y/z offset, zero offset; `moveRooms` x/y only |
| 6 | same model object for no-ops (all ops), new `rooms` array on change, frozen inputs, bad args throw RangeError (NaN, zero grid, unknown/`constructor` id, bad face, bad props) |
| 7 | F1 move B; P1 push north (overlap area 9 both sides); R3 delete B; F1 duplicate B; ST1 base changes (roof/outdoors) |
| 8 | 150 seeds x 25 ops from R3 and ST1 with my own PRNG and op mix; `checkSurfaceInvariants` empty after each step; memoised == structuredClone derivation |
| 9 | snapshot walk back and forward: derived surfaces equal recorded ones (model-level; I did not drive T2's registry, the developer's test does) |
| 10 | `normalizeNorthAngle`; `validateSite` ends/rejects with field names; `setSiteSettings` same model for no-op, same `rooms` array, validate-before-change |
| drift | 1000 nudges of 0.3048 out and back are exact (move and push) |

## Uncovered criteria
None by my file plus the developer's. AC9 through the real registry relies on the developer's test only.

## Handoff notes
- Handoff is correct and followable. `git status` showed an uncommitted two-line edit to OWNER_GUIDE.md in the worktree (a "Kanban card" line); I did not commit it.
- The PR had no CI checks before my push (developer commits skip CI); see CI result in the card.

## CI (head 8286b75): FAIL, check `ci` (run 48200101741)
`npm test` on the runner: 5 failed, 727 passed. All five are `TestTimeoutError: Test timed out in 5000ms`:
- `src/model/ops.surfaces.test.ts:310` (1 case) and `:396` (2 cases): the developer's 200x20 random sequences (R3, ST1 and the undo/redo run), no per-test timeout.
- `src/model/t7.tester.test.ts:259` (2 cases): my own random loops, same cause. I fixed mine with a 120 s timeout in the next commit.
Locally these pass (the model suite takes about 11 s) but the default 5 s limit is too tight on the runner. The developer's tests need an explicit timeout (or fewer/lighter iterations).

## Round 2 (head 2180285 + this report)
Commands: `npx vitest run src/model` (10 files, 254 passed), `npx tsc --noEmit` clean, prettier clean.
The developer added a 120 s timeout to the 200x20 tests; count unchanged. The OWNER_GUIDE line is now committed. All ACs 1-10 still covered. CI result is in the card.
