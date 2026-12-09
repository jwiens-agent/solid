# TEST_REPORT: T21 fix round 1 (PR #17)

Head tested: c5686a8 (developer) plus my `src/prefs/t21.round1.tester.test.ts`.

## Cases (all in `src/prefs/t21.round1.tester.test.ts`)

| Case | Item | Result |
| --- | --- | --- |
| R1 default-equal list restores default, saved record has no orbit key | 1 | pass |
| R1b `[]` unbinds, survives parse/serialize | 1 | pass |
| R2 reset pan refused (bad-args, names orbit), state/writes unchanged | 2 | pass |
| R2b `run` with a conflict calls ui.notify once, never setPrefs | 2 | pass |
| R2c non-conflicting reset and reset-all still work | 2 | pass |
| R3 mixed apply: 1 publication, 1 write with final record, no undo | 3 | pass |
| R3b rejected apply: 0 publications, 0 writes | 3 | pass |
| R3c `setProjectSettings` without extra keeps gestures; with extra merges in one publish | 3 | pass |

Item 4 (OWNER_GUIDE) checked by reading the diff: the backup/fresh-profile note is there. The developer's round-trip test (`round1.test.ts`) covers the set/reset round-trip.

## Mutation checks
- `src/features/prefs/commands.ts` reverted to 9c0f537: R1, R2, R2b, R3 fail (4).
- `src/core/context.ts` reverted to 9c0f537: R3, R3c fail (2).

## Commands and results
- `npx vitest run`: all test files pass (878 tests at the time).
- `npx eslint .`, `npx prettier --check .`: clean.
- `npx tsc -b`: **2 errors in the developer's `src/features/prefs/round1.test.ts`**:
  - line 101: `notify.mock.calls[0][0]` "Object is possibly 'undefined'" (TS2532)
  - line 142: `JSON.parse(writes[0])` string | undefined (TS2345)
  (They come from noUncheckedIndexedAccess. My own file had the same issue, fixed with `!`.) The handoff says tsc passes, which is wrong at this head.

## Uncovered criteria
None. e2e was not run by me (no change to e2e specs).

## Handoff notes
- Handoff says full suite passes: false for the tsc step, see above.

## Round 1, re-test after typecheck fix (head 508e22e)
Developer fixed the two strict-index TS errors in round1.test.ts. Re-ran locally: `npx tsc -b`, eslint, prettier --check and `npx vitest run` all clean/pass, including my 8 round-1 cases in src/prefs/t21.round1.tester.test.ts. CI result is recorded in the card verdict.

## Round 1, re-test after typecheck fix (head 508e22e)
Developer fixed the two strict-index TS errors in round1.test.ts. Re-ran locally: `npx tsc -b`, eslint, prettier --check and `npx vitest run` (44 files, 878 tests) all clean/pass, including my 8 round-1 cases in src/prefs/t21.round1.tester.test.ts.

## Round 1, re-test after typecheck fix (head 508e22e)
Developer fixed the two strict-index TS errors in round1.test.ts. Re-ran locally: `npx tsc -b`, eslint, prettier --check and `npx vitest run` (44 files, 878 tests) all clean/pass, including my 8 round-1 cases in src/prefs/t21.round1.tester.test.ts.
