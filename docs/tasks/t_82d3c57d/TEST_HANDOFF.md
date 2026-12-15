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

## Round 2

Fixes from the architect's round-1 decision (PR #47). Changed: `src/model/ops.ts` (new exported `pushMembers(model, members, worldDelta, grid)`, the member-move and R5.9 clamp part of `pushFace`; `pushFace` calls it, behaviour unchanged, its tests untouched), `src/model/gridSnap.ts` (`snapRoomsToGrid` rewritten), `src/features/gridSnap/commands.test.ts` (new describe "round 2").

How it works now: the original partner sets are captured once. One target per set (nearest line of the set's plane; thin-room rule raises an upper plane to lower + 1 step at resolution, so A[0.1,0.3]/B[0.3,2.1] give plane 0.3 -> 1). Each set moves once through `pushMembers` with the ORIGINAL member list. A notice is raised only when a set's plane ends off its target, and names only UNSELECTED members of that set at minimum size on the moved axis that would shrink. The `members[0]` fallback is gone from `snapRoomsToGrid` (the surface path `snapSurfacesToGrid` is unchanged).

### Results through the registered `selection.snapToGrid` (grid 1 m, depth 3 unless given), both orders
| Case | Order | Result planes | Partners after | Notice | Undo steps |
|---|---|---|---|---|---|
| F1: A x[0.6,2.6] y[0,4.4] selected; C x[2.7,4] y[4.4,6.4] unselected | A | A x[1,3] y[0,4]; C x[2.7,4] y[4.4,6.4] (unchanged) | none | none | 1 |
| Q25: A[0,4.6], B[4.6,5.6] selected; Thin[5.6,6.8] unselected | A,B | A[0,4.8] B[4.8,5.8] Thin[5.8,6.8] | A:east-B:west, B:east-Thin:west | "Snap to grid: Thin stopped a face short of its grid line (a room keeps at least one grid step)." | 1 |
| Q25 | B,A | same as above | same | same text | 1 |
| Thin room: A[0.1,0.3], B[0.3,2.1] selected | A,B | A[0,1] B[1,2] | A:east-B:west | none | 1 |
| Thin room | B,A | same | same | none | 1 |

(Single-room F1 has one order only.) Second run on the thin-room result is a no-op (same model object, still one undo step).

### Test cases (all in `npx vitest run src/features/gridSnap`)
- "F1: an unselected room that is not an original partner stays put" (AC3).
- "Q25: the notice names only Thin" x2 orders; one notice, text contains Thin, not A or B.
- "thin rooms: shared plane gets one target" x2 orders; A[0,1], B[1,2], shared wall, no notice, one undo, second run no-op.
- Round-0 and tester permutation tests still pass.
- Without the fix (old gridSnap.ts/ops.ts, new tests) 6 of the new tests fail, as expected.

### Mutation checks (tester)
1. Make the move use pushFace's re-derived set again (replace `pushMembers(m, mv.members, ...)` by `pushFace` on the rep face): F1 must fail.
2. Re-add a `members[0]` fallback in the notice: Q25 / thin-room tests must fail.
3. Resolve targets per face (skip the shared per-set target): thin-room test must fail.

Full suite: `npm test` (note: on a low-memory machine run `npx vitest run --maxWorkers=2`; a SIGKILL of a worker is memory, not a failure). Expected: 2040+ tests, all pass (measured: 121 files, 2050 tests passed).

## Round 3

Surface Snap now runs the same planner as room Snap (`planSnap` in `src/model/gridSnap.ts`; only the input faces differ). `pushFaceTo` and its `members[0]` fallback are gone; `pushFace` is unchanged. Partner sets come from the original model, one move per set, and the result does not depend on selection order. The notice names a room only if its face would shrink it, it is at minimum size on that axis, and it is not selected on that axis.

New tests: `src/features/gridSnap/t32.round3.surfaces.test.ts` (S1, S2, S3 through `registry.run('selection.snapToGrid')`, every order). Round-0/1 room cases stay in `t32.round1.tester.test.ts` and `t32.round2.tester.test.ts`. Run: `npx vitest run src/features/gridSnap`. Full suite: `npm test` (128 files, 2125 tests at this commit).

Results through the registered command (grid 1 m unless the case says otherwise; `noop` = a second run changed nothing and added no undo step). Every row matches the architect's Required column.

| Case | Selection order | Planes after | Partners after | Notice | Undo depth | Second run no-op |
|---|---|---|---|---|---|---|
| F1 | A | `{A:x[1,3] y[0,4],C:x[2.7,4] y[4.4,6.4]}` |  | [] | undo=1 | noop=true |
| Q25 | A,B | `{A:x[0,4.8] y[0,3],B:x[4.8,5.8] y[0,3],Thin:x[5.8,6.8] y[0,3]}` | A:east->B:west B:east->Thin:west B:west->A:east Thin:west->B:east | ["Thin stopped a face short of its grid line"] | undo=1 | noop=true |
| Q25 | B,A | `{A:x[0,4.8] y[0,3],B:x[4.8,5.8] y[0,3],Thin:x[5.8,6.8] y[0,3]}` | A:east->B:west B:east->Thin:west B:west->A:east Thin:west->B:east | ["Thin stopped a face short of its grid line"] | undo=1 | noop=true |
| S1 (F1) | A:east,A:north | `{A:x[0.6,3] y[0,4],C:x[2.7,4] y[4.4,6.4]}` |  | [] | undo=1 | noop=true |
| S1 (F1) | A:north,A:east | `{A:x[0.6,3] y[0,4],C:x[2.7,4] y[4.4,6.4]}` |  | [] | undo=1 | noop=true |
| S2 (Q25, one face) | A:east | `{A:x[3.6,4.6] y[0,3],Thin:x[4.6,5.6] y[0,3]}` | A:east->Thin:west Thin:west->A:east | ["Thin stopped a face short of its grid line"] | undo=0 | noop=true |
| S3 (Q25, two faces) | A:east,B:east | `{A:x[0,4.8] y[0,3],B:x[4.8,5.8] y[0,3],Thin:x[5.8,6.8] y[0,3]}` | A:east->B:west B:east->Thin:west B:west->A:east Thin:west->B:east | ["Thin stopped a face short of its grid line"] | undo=1 | noop=true |
| S3 (Q25, two faces) | B:east,A:east | `{A:x[0,4.8] y[0,3],B:x[4.8,5.8] y[0,3],Thin:x[5.8,6.8] y[0,3]}` | A:east->B:west B:east->Thin:west B:west->A:east Thin:west->B:east | ["Thin stopped a face short of its grid line"] | undo=1 | noop=true |
| r0 chain | A,B,C | `{A:x[0,5] y[0,3],B:x[5,6] y[0,3],C:x[6,7] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 chain | A,C,B | `{A:x[0,5] y[0,3],B:x[5,6] y[0,3],C:x[6,7] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 chain | B,A,C | `{A:x[0,5] y[0,3],B:x[5,6] y[0,3],C:x[6,7] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 chain | B,C,A | `{A:x[0,5] y[0,3],B:x[5,6] y[0,3],C:x[6,7] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 chain | C,A,B | `{A:x[0,5] y[0,3],B:x[5,6] y[0,3],C:x[6,7] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 chain | C,B,A | `{A:x[0,5] y[0,3],B:x[5,6] y[0,3],C:x[6,7] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 closet | A,B,C | `{A:x[0,3] y[0,3],B:x[3,3.5] y[0,3],C:x[3.5,6.5] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 closet | A,C,B | `{A:x[0,3] y[0,3],B:x[3,3.5] y[0,3],C:x[3.5,6.5] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 closet | B,A,C | `{A:x[0,3] y[0,3],B:x[3,3.5] y[0,3],C:x[3.5,6.5] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 closet | B,C,A | `{A:x[0,3] y[0,3],B:x[3,3.5] y[0,3],C:x[3.5,6.5] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 closet | C,A,B | `{A:x[0,3] y[0,3],B:x[3,3.5] y[0,3],C:x[3.5,6.5] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 closet | C,B,A | `{A:x[0,3] y[0,3],B:x[3,3.5] y[0,3],C:x[3.5,6.5] y[0,3]}` | A:east->B:west B:east->C:west B:west->A:east C:west->B:east | [] | undo=1 | noop=true |
| r0 overlap | A,B | `{A:x[0,5] y[1,3],B:x[5,6] y[1,2]}` | A:east->B:west B:west->A:east | [] | undo=1 | noop=true |
| r0 overlap | B,A | `{A:x[0,5] y[1,3],B:x[5,6] y[1,2]}` | A:east->B:west B:west->A:east | [] | undo=1 | noop=true |
| thin room | A,B | `{A:x[0,1] y[0,3],B:x[1,2] y[0,3]}` | A:east->B:west B:west->A:east | [] | undo=1 | noop=true |
| thin room | B,A | `{A:x[0,1] y[0,3],B:x[1,2] y[0,3]}` | A:east->B:west B:west->A:east | [] | undo=1 | noop=true |

S1: C `x[2.7,4] y[4.4,6.4]` is unchanged (same numbers, checked with toEqual). S2: undo depth 0 because nothing moves; the notice names Thin only. S3: planes 4.8 / 5.8, notice names Thin only, B is not named because it owns a selected face on that axis.

Mutation checks for the tester: derive surface partner sets from the edited model (S1 fails); drop condition (a) or (c) in the notice rule (S2 or S3 notice fails); apply faces in input order instead of the sorted up/down order (S3 orders differ).
