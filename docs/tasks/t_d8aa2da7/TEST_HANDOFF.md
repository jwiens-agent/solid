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
| 3 | `screenOf` equals `Vector3.project` | same file, "matches Vector3.project ..." | every corner within 0.5 px | 1 |
| 4 | `screenOf` is null with no canvas/viewport or behind the camera | same file | passes | 1 |
| 5 | Each helper used once | `npx playwright test e2e/helpers.spec.ts --project=firefox` and `--project=chromium` | 5 tests pass per browser; `pickSurface` selects exactly `[{kind:'surface',roomId,face}]` | 2 |
| 6 | Phase 1 suite unchanged | whole e2e in both browsers | all pass, same test count as `main` + 5 | 3 |
| 7 | No product change | `git diff --stat origin/main...HEAD -- src` | only `src/testing/hook.ts`, `probes.ts`, `probes.test.ts` | 4 |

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
2. `pickSurface` retries at most once. Mutation check: in `e2e/helpers/canvas.ts` delete the second `clickAt` or
   break the camera in `screenOf` (`src/testing/hook.ts`, change `FOV_DEGREES`); `e2e/helpers.spec.ts` and
   `probes.test.ts` must fail. If the selection is wrong after two clicks the error names the actual selection.
3. `screenOf` is null with the room behind the camera; the helper polls (bounded, 10 s) until a point is in the canvas.

## Sandbox note from the developer

The developer sandbox could not run Firefox (the page never renders, even `smoke.spec.ts` on unmodified
code fails) and its Chromium crashes often under memory pressure. Chromium results locally: helpers spec 5/5;
clipboard, edit-surface, focus, inspector, selection, shared-shortcuts, edit-surface.tester, paste-preview(+tester),
inspector.tester and perf specs pass (one flaky clipboard case passed on rerun). Firefox is covered only by CI.
