# Test report: T32 F1 order-independent reference plane (t_056357d4), round 1

Head tested: e1b6863 (developer). I added no test files: `src/features/gridSnap/t32.f1.test.ts` already covers the four runs.

## Cases (all PASS on e1b6863)
| Case | Result |
|---|---|
| rooms A,B / rooms B,A / surfaces A.east,B.west / surfaces B.west,A.east: partners `A:east<->B:west`, 1 undo step, second run no-op, no invariant errors | PASS (4) |
| Both orders give an identical model in each mode | PASS |
| Final planes: rooms mode A x[0,4], B x[4.0004,8]; surfaces mode A x[0,4], B x[4.0004,7.5002] (both orders) | PASS |
| Mutation: in a scratch clone (`~/scratch/t_056357d4/c`) I restored the selection-dependent reference (`rep: {roomId: id, face}`, target from the selecting room's plane) | the regression FAILS as expected: `expected [A 0..4.9996, B 5..8] to equal [A 0..4, B 4.0004..8]` (1 failed, 5 passed) |
| Existing gridSnap / gridSnap.tester / command / T32 round-3 S1-S3, F1, Q25, thin-room tests, unchanged | PASS (8 files, 112 tests) |
| `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts` | PASS (1001 tests) |

## Commands and results
- `npx tsc --noEmit`: clean
- `npm test`: 135 files, 2183 tests pass
- `npm run lint`: clean (prettier ok); `npm run build`: ok
- `npx playwright test e2e/grid-snap.spec.ts --project=chromium`: 4 passed. Firefox runs in CI.

## Acceptance criteria
1. Reference plane = lowest member plane, ties by room id (then face), used for rounding and displacement: diff reviewed, only `planSnap` set creation changed; covered by the regression and mutation.
2. Registry regression, four runs: covered. Fails on main/mutation: shown.
3. Existing tests unchanged and passing: yes (diff touches no existing test). `snapGroupDelta` untouched.
4. GUIDE_NOTES.md present, one line.
Uncovered: none.

## Notes on the handoff
- The card says "identical final model in all four runs". The two modes legitimately differ (surface mode moves only the selected set; rooms mode also snaps B's far wall), so identity holds per mode across orders. The test asserts that; I accept it.
- The 0.4 mm gap is kept, so B's west wall lands at 4.0004, not exactly 4. This is per the design (one delta per set).
- The tie-break has no direct test (equal planes with different ids); it is not required by the card.

## CI
See the final section appended below.
