# Test handoff: T32 F1 order-independent reference plane

Setup (worktree/branch `fix/t32-f1-reference-plane`): `npm ci` in a fresh scratch copy under $HOME.

Change: `planSnap` in `src/model/gridSnap.ts` now picks, per original partner set, the lowest member plane
(ties: smallest room id, then face) as reference for both rounding and displacement.

## Cases (`src/features/gridSnap/t32.f1.test.ts`, via `registry.run('selection.snapToGrid')`)
A `x[0,4.4998]`, B `x[4.5002,7.5002]` (depth 3), 1 m grid. Four runs: rooms A,B / rooms B,A / shared surfaces A.east,B.west / B.west,A.east.
- Expected final (rooms, both orders): A x[0,4], B x[4.0004,8]. (surfaces, both orders): A x[0,4], B x[4.0004,7.5002].
  The 0.4 mm gap is kept (whole set moves by one delta), so the wall stays shared. Rooms mode also snaps B's far wall.
  Modes differ only because surface mode moves just the selected set.
- Each run: partners `A:east<->B:west`, 1 undo step, second run no-op, surface invariants clean.
- AC (fails on main): on main, rooms B,A ends A x[0,4.9996], B x[5,8] while rooms A,B ends x[0,4]: order-dependent.
  Check: `git stash -- src/model/gridSnap.ts` (or checkout main's file) and run the test: 1 failed, 5 passed ("both orders end in the identical model").

## Full suite
`npm test` (expect all pass; full run here: 135 files, 2183 tests pass), `npx tsc --noEmit`, `npm run lint`, `npm run build`,
`npx playwright test e2e/grid-snap.spec.ts --project=chromium`. Existing gridSnap/command/p2.random tests are untouched; random at 500 seeds per tester instructions.
