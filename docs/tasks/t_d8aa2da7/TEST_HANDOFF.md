# T29 test handoff: shared e2e helpers and test probes

T29 is test infrastructure. No product code changes (AC4). All unit and e2e tests pass.

## Setup (in a fresh scratch copy under $HOME, never /tmp)

```
git clone --branch feat/t29-e2e-helpers <repo path> ~/scratch/t29/pr && cd ~/scratch/t29/pr
npm ci
npx playwright install firefox chromium
```

## Full suites

```
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e:firefox          # headed, wraps itself in xvfb-run
npm run e2e:chromium
```

Expected: every command exits 0, all tests pass.
AC3: count e2e tests on `main` and on the PR head with `npx playwright test --list --project=firefox | tail -1`
(and `--project=chromium`). The PR adds exactly the 5 tests of `e2e/helpers.spec.ts` per browser;
every other count is unchanged. The PR body quotes both numbers from the final head's CI run.

## Test cases

| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| 1 | `probe` returns a registered value | `npx vitest run src/testing/probes.test.ts` | "returns a registered probe's value" passes | 1 |
| 2 | `probe` throws on an unknown name | same file | message `unknown probe "t29.nope"` and the registered names | 1 |
| 3 | `screenOf` and `screenPoint` return what the registered projector returns (round 1) | same file | passes | 1 |
| 4 | `screenOf` is null with no canvas/viewport or behind the camera | same file | passes | 1 |
| 5 | Each helper used once | `npx playwright test e2e/helpers.spec.ts --project=firefox` and `--project=chromium` | 5 tests pass per browser; `pickSurface` selects exactly `[{kind:'surface',roomId,face}]` | 2 |
| 6 | Phase 1 suite unchanged | whole e2e in both browsers | all pass, same test count as `main` + 5 | 3 |
| 7 | Only seam lines outside `src/testing` (round 1) | `git diff --stat origin/main...HEAD -- src` | `src/testing/**` plus the seam in `src/canvas/Viewport.tsx` and `src/canvas/sceneSync.ts` | 4 |

## Moved specs (test behaviour must not change)

Every edit replaced a hand-written click on a surface with `pickSurface` (surface click -> `pickSurface`),
or a name assertion with `surfaceLabel`. Read each diff; no assertion was loosened beyond what
`surfaceLabel` accepts (compass label or D55 name).

- `e2e/clipboard.spec.ts`: A's wall click and B's Shift click -> `pickSurface` + `clickAt(faceScreenPoint)`; local `pointOf` removed.
- `e2e/edit-surface.spec.ts`: five wall clicks -> `pickSurface`. The local `click`/`pointOf` stay for drag maths, shift click and empty-space clicks.
- `e2e/edit-surface.tester.spec.ts`: five wall clicks -> `pickSurface`.
- `e2e/focus.spec.ts`: `clickWall` -> `pickSurface` (its own selection assertion stays); local `pointOf` removed.
- `e2e/inspector.spec.ts`: D's wall click -> `pickSurface`; `'B · West wall'` -> `surfaceLabel('west','B')`.
- `e2e/inspector.tester.spec.ts`: `'A · East wall'`, `'B · West wall'` -> `surfaceLabel`.
- `e2e/paste-preview.spec.ts`, `e2e/paste-preview.tester.spec.ts`: `copyRoom` click -> `pickSurface`; local `pointOf` removed (tester file).
- `e2e/perf.spec.ts`: drag test click -> `pickSurface`; the 20-nudges test -> `pickRoom` (see edge case 1).
- `e2e/selection.spec.ts`: wall clicks -> `pickSurface` (the later `pa`/`pb` variables removed, unused).
- `e2e/shared-shortcuts.spec.ts`: `clickWall` -> `pickSurface`.

Other Phase 1 specs click on the canvas to draw, orbit or drag, not to select a surface, so they are untouched.
Re-grep to confirm: `grep -nE "screenPoint|pointOf" e2e/*.spec.ts`.

## Edge cases

1. `perf.spec.ts` "20 nudges": the original clicked the north face and then ran `selection.selectRoom`
   without asserting which surface the click hit (a click can hit the top face). `pickSurface` would
   fail there, so it uses `pickRoom`, which keeps the same click then `selectRoom`.
2. `pickSurface` retries at most once. Mutation check: in `src/canvas/sceneSync.ts` break `projectToRect` (for example
   return `null`, or drop the camera zoom); `src/canvas/sceneSync.test.tsx`, `probes.test.ts` and `e2e/helpers.spec.ts` must fail. Moving the first click off the canvas is absorbed by the retry. Deleting the second `clickAt` is NOT detected under Phase 1: with the Phase 1 click rule the first
   click already selects the surface, so the retry is never reached. T30's room-first spec will exercise the retry.
   If the selection is wrong after two clicks the error names the actual selection.
3. `screenOf` is null with the room behind the camera; the helper polls (bounded, 10 s) until a point is in the canvas.

## Sandbox note from the developer

The developer sandbox could not run Firefox (the page never renders, even `smoke.spec.ts` on unmodified
code fails) and its Chromium crashes often under memory pressure. Chromium results locally: helpers spec 5/5;
clipboard, edit-surface, focus, inspector, selection, shared-shortcuts, edit-surface.tester, paste-preview(+tester),
inspector.tester and perf specs pass (one flaky clipboard case passed on rerun). Firefox is covered only by CI.

## Round 1

What changed: the mirror `PerspectiveCamera` is gone from `src/testing/hook.ts`. `__solid.screenOf` and
`__solid.screenPoint` both call one world-point projector `(p: Vec3) => ScreenPoint | null`. `src/canvas/Viewport.tsx`
registers it through `setScreenPointProbe` (now taking a world projector, in `src/canvas/sceneSync.ts`); it runs
`renderer.syncCamera()`, then `projectToRect(p, renderer.camera, canvasRect)`, and is cleared on unmount. It is null with no
viewport, a non-finite result, or NDC z outside [-1, 1]. Authorized AC4 exception: only these seam lines outside
`src/testing/**`; `draw()` is untouched. `e2e/inspector.spec.ts:280` now uses `surfaceLabel('top', 'A')`.

How to test:

1. `grep -rn "PerspectiveCamera\|new .*Camera" src/testing` prints nothing.
2. `npx vitest run src/canvas/sceneSync.test.tsx src/testing/probes.test.ts`: all pass. They cover: projector equals
   `Vector3.project` within 0.5 px for a room corner on a camera with non-default aspect, near, far and zoom; a point beyond
   far (and one behind the camera) is null; `screenOf`/`screenPoint` return exactly what a stub projector returns; with none
   registered both are null.
3. Mutation: in `projectToRect` skip `.project(camera)` zoom, for example set `camera.zoom = 1` before projecting, or
   change `scratch.z > 1` to `false`; `sceneSync.test.tsx` must fail.
4. `git diff --stat origin/main...HEAD -- src`: only `src/testing/**`, `src/canvas/Viewport.tsx`, `src/canvas/sceneSync.ts`
   (plus `sceneSync.test.tsx`).
5. `npx playwright test e2e/helpers.spec.ts e2e/inspector.spec.ts e2e/selection.spec.ts e2e/draw.spec.ts e2e/edit-surface.spec.ts e2e/focus.spec.ts e2e/shared-shortcuts.spec.ts --project=chromium` (one file at a time in the sandbox).
6. Full suite: `npm test`; expected 1816 tests in 111 files pass.
7. Hard-coded surface names left in e2e specs: `grep -rnE "· (Top|Bottom|North|South|East|West)" e2e` shows only
   `e2e/helpers.spec.ts` lines 87, 90, 91, the tests of `surfaceLabel` itself.
