# T32 test handoff: grid lines (nudge, drag, Snap selection to grid)

Branch `wt/t_82d3c57d`. Card t_82d3c57d. Spec: docs/PLAN.md T32, D56, D57, D58, D63, D68; SPEC P2-R6, P2-7.

## Setup

```
cd <fresh scratch copy under $HOME of the branch>
npm ci --no-audit --no-fund
```

## Full suite

```
npm run typecheck
npx eslint . --ignore-pattern '.worktrees/**' && npx prettier --check .
npm test
npx vite build
```

Expected: all green, no failures. Do not pin counts.

## What changed (code)

- `src/model/gridSnap.ts` (new): `isOnGrid`, `nextGridLine`, `nearestGridLine`, `snapGroupDelta`, `nudgeGroupDelta`, `snapRoomsToGrid`, `snapSurfacesToGrid`.
- `src/features/nudge/commands.ts`: with snapping ON a nudge goes to the next grid line strictly beyond (the tenth for Shift); with snapping OFF it moves exactly 1 or 10 steps, as before.
- `src/features/gridSnap/commands.ts` (new): `selection.snapToGrid`, default `Ctrl+Shift+G`, toolbar group `edit`.
- The surface drag already ends on a grid line (`snapPushDistance` in `src/canvas/tools/select.ts`, untouched: T33 owns src/canvas). Unit-tested in `gridSnap.test.ts`.

## Unit tests (run by `npm test`)

| Case | Input | Expected | AC |
| --- | --- | --- | --- |
| isOnGrid / nextGridLine | values ±1e-7 off a line; off-grid values; count 10; IP grid 0.3048 | on-grid moves one full step, off-grid goes to the nearest line beyond; tenth line counts the first as first | AC1 |
| Group delta | rooms at x 0.7 and 5.0 | group's lowest corner is snapped, one delta for all rooms | AC1 (Q21) |
| Nudge surfaces (`src/features/nudge/gridLines.test.ts`) | east face at 4.3 on 0.5 grid, ArrowRight | 4.5, then 5; shared wall moves in both rooms; clamp holds; one undo step; snap off = +1 step | AC2 |
| Nudge rooms | room at x 0.3, ArrowRight | x 0.5, size kept | AC2 |
| Snap command (`src/features/gridSnap/commands.test.ts`) | off-grid rooms | every face on a line; one undo; runs with snapping off (Q30); thin room ends one step thick; shared wall stays shared; clamp message names the blocking room (Q25) | AC3 |
| Default key | defaults table | `Ctrl+Shift+G` → `selection.snapToGrid`, no conflict, not browser-reserved | AC4 |
| Saved override | override already uses Ctrl+Shift+G | override kept, new default unbound, one message (Q19/D46) | AC4 |
| Random (`src/model/p2.random.test.ts`) | 50 seeds × 40 steps × 2 start models (R3, ST1) | invariants empty after every step, shared planes kept by Snap, exact undo/redo; failure prints seed and steps | AC5 |

More seeds: `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts` (developer ran it: 1001 passed).

Phase 1 specs edited (D68.2, authorised by the PM). A nudge now ends on a grid line, so rooms that start off-grid land on a line:
- e2e/inspector.spec.ts AC4: room.depth after the north-wall nudge is `10'` (was `10' 10 1/8"`).
- e2e/inspector.spec.ts AC7: B.x after ArrowRight is 4.2672 (was 4.3048), at both checks (first nudge and after redo).
- e2e/inspector.tester.spec.ts AC7: B.x 4.2672 (was 4.3048); and the north-wall nudge now goes from 3 m to the 10 ft line, 3.048 m, so the east overlap grows by 0.048 x 3 m² (was 0.3048 x 3) and the overlap text is `6' 8 5/8" × 9' 10 1/8" · 66.13 ft²` (was `7' 6 3/4" ... 74.43 ft²`).
- e2e/perf.spec.ts "20 nudges": the room starts at y=12 (off the 0.3048 grid), so after 20 nudges y is firstLine + 19 steps (firstLine = next grid line beyond y0), and one undo gives firstLine + 18 steps (was y0 + 20 and y0 + 19 steps).
No unrelated assertion was changed. The four edited tests pass in Chromium locally. Other nudge users (edit-surface, focus, names, shared-shortcuts, paste-preview and their tester specs) were checked by reading and are left to exact-head CI: the shared sandbox was out of memory and crashed Chromium on whole-file runs.

## e2e (Chromium per file; Firefox via CI)

```
npx playwright test e2e/grid-snap.spec.ts --project=chromium
```

Expected: 4 passed.
1. An off-grid room (size 4.1, nudged with snapping off) returns onto the grid with one arrow press.
2. With snapping off (`g s`), ArrowLeft moves one step; `g s` turns it back on.
3. A surface drag past an off-grid east wall ends on a grid line.
4. Two rooms sharing an off-grid wall: `Ctrl+Shift+G` puts all faces on lines, the Inspector still shows the partner, one `Ctrl+Z` restores both rooms. (AC6)

Also pass: `e2e/edit-surface.spec.ts`, `e2e/keyboard.spec.ts`, `e2e/commands.spec.ts`.

## Mutation checks for the tester

- D56 "strictly beyond" → "at or beyond" in `nextGridLine`: gridSnap tests fail.
- Group snap per room corner instead of group lowest: `snapGroupDelta`/nudge-room tests fail.
- `pushFaceTo` moving only the selected room's side: shared-wall unit tests and e2e 4 fail.

## Edge cases

- Nothing to move: no undo step, no message. Empty selection: command disabled.
- Thin room (< half a step): ends exactly one step thick.
- Clamp (neighbour too thin): face stops short, status message names the neighbour.

## Round 1

Fixes the architect's round-0 findings (PR #47 comment). Setup as before: `npm ci` inside your scratch copy only.

### 1. `snapRoomsToGrid` does not depend on selection order (D58, AC3, Q25)

Targets and partner sets come from the original model; moves run per axis (planes going up from the highest down, planes going down from the lowest up), then settle in a few more passes. Blockers are judged on the final model. Unit tests: `src/features/gridSnap/commands.test.ts`, describe "selection order does not matter" (run it with `npx vitest run src/features/gridSnap`).

Probe through the registered `selection.snapToGrid` command, each in BOTH selection orders (also B,A,C and B,C,A for the chain). Expected in every order: no notice, `history.undoDepth()` = 1, partners kept, a second run is a no-op with no new undo step.

| Case | Grid | Rooms (x, or x and y) | Expected |
| --- | --- | --- | --- |
| Chain | 1 m | A [0,4.6], B [4.6,5.6], C [5.6,6.6] | A [0,5], B [5,6], C [6,7]; A:east-B:west and B:east-C:west partners |
| Overlapping y | 1 m | A x [0,4.6] y [0.6,2.6]; B x [4.6,5.8] y [0.7,0.9] | A x [0,5] y [1,3]; B x [5,6] y [1,2]; A:east-B:west partners |
| Closet | 0.5 m | A [0.1,3.2], B [3.2,3.7], C [3.7,6.7] | A [0,3], B [3,3.5], C [3.5,6.5]; both walls shared |

Also: the Q25 unselected-blocker test ("the clamp case ...") still passes; a thin unselected room still produces the notice naming it, and a room that clamped nothing (A) is not named.

Mutation checks (the developer did not run these; the tester records them): (a) read targets from the partially updated model, room by room: the chain and y-overlap regressions fail in the A,B,C order; (b) add every selected room to the blocker list: the "no notice" assertions fail; (c) rooms moved in selection order without the up/down ordering: expect the chain case to fail.

### 2. AC6 e2e "off-grid room" starts from an off-grid corner

`e2e/grid-snap.spec.ts` "an off-grid room comes back onto the grid with one arrow press": snap-off nudges put the corner at 0.3048 m, `prefs.apply` sets the grid to 0.5 m, the test asserts `!onGrid(x)` and `!onGrid(y)` (the precondition), then one `ArrowRight` gives x exactly 0.5, one `ArrowUp` gives y exactly 0.5 in that direction, a second `ArrowRight` gives 1.0.
Run: `npx playwright test --project=chromium e2e/grid-snap.spec.ts` (4 passed). Mutation: start the room on-grid (skip the snap-off nudges): the precondition assertion fails with "precondition: x=... must be off the grid".

### 3. Extras

- `src/model/gridSnap.test.ts`: D56 boundary (1e-6 on, 2e-6 off).
- `src/model/p2.random.test.ts`: the checks now also run for steps that record no undo step. Run `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts` (1001 tests pass).
- Run in a sandbox with little free memory the browser may crash ("Target crashed"); rerun the spec.

Full suite: `npm test`; expected: 120 files, 2029 tests pass.
