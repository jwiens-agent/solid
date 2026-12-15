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

Phase 1 specs edited: none. All Phase 1 nudge tests pass unchanged (they start on-grid, so snapped and unsnapped nudges agree).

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
