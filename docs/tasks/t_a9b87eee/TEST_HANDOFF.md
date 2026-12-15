# T34 test handoff

## Setup
```
cd <your scratch copy of branch wt/t_a9b87eee>
npm ci
```
If the sandbox kills workers: `--maxWorkers=1`. If port 4173 is taken, copy `playwright.config.ts` with another port and use `-c`.

## Unit tests
`npx vitest run --maxWorkers=1`: all pass (no count pinned). New or extended:
- `src/canvas/straightOn.test.ts` (AC1): six view directions give z,z,y,y,x,x; 0.9 degrees off gives the axis; 1.1 gives null; non-unit and bad input.
- `src/canvas/tools/roomDrag.test.ts` (AC2): top/front/right deltas have no view-axis part; lowest corner on grid; snapping off gives raw delta; two rooms move together and keep the shared wall; below 4 px is a click; Esc restores with no undo step; unselected room never drags (Q22); surface-level room starts the surface drag; oblique view moves nothing, message once per drag, no message for a click.
- `src/features/room/move.test.ts` (AC3): `room.move` is one undo step, sizes unchanged, adjacency appears and ends with contact, bad arguments change nothing.
- `src/model/p2.random.test.ts` (AC4): new `roomMove` op; `P2_RANDOM_SEEDS=500 npx vitest run src/model/p2.random.test.ts` should pass.

## e2e (AC5), per spec file
`npx playwright test e2e/room-drag.spec.ts --project=chromium --workers=1`: 8 tests pass (perspective and orthographic: top/front/right move axes, grid, one Ctrl+Z; Esc; two rooms; plus oblique view message once with surface drag still working; unselected press-drag does nothing).
Also run `e2e/selection.spec.ts`, `e2e/ortho.spec.ts`, `e2e/grid-snap.spec.ts` (AC6, unchanged).

## Edge cases
- Drag exactly 4 px or less: a click.
- View 0.9 degrees off an axis (move the orbit slightly): still moves. 1.1 degrees: message.
- Existing specs edited: none.

## Mutation checks to record
Widen tolerance to 2 degrees: straightOn tests fail. Keep the view-axis component in the delta: roomDrag tests fail. Snap each room's corner instead of snapGroupDelta: the two-room shared-wall test fails.

## Checks
`npm run typecheck`, eslint, `npx vite build`.
