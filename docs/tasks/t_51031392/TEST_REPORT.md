# T36 Part hover highlight: TEST_REPORT

Tested developer commit b699a90 (PR #53, branch `feat/t36-part-hover`) in a fresh clone under
`~/scratch/t_51031392/t36` (`npm ci`, Chromium from `/opt/playwright`). The tester adds one file,
`e2e/parts-hover.tester.spec.ts`, and the screenshots in this folder. No application code changed.

## Local results (Chromium; Firefox is in exact-head CI)

| # | Case | Result |
|---|------|--------|
| U1-U6 | Developer unit tests `partHighlight.test.tsx`, `PartsList.test.tsx` (set/clear/probe, selection clear, model change and undo clear, store and history untouched, SceneSync overlay, row hover and unmount) | pass (inside the full suite) |
| E1-E3 | `e2e/parts-hover.spec.ts` (perspective, ortho, selection change and undo clear) | pass, 3 of 3 |
| P | `e2e/perf.spec.ts` (50 rooms) | pass, 5 of 5 |
| - | `e2e/parts.spec.ts` (T35, unchanged) | pass, 3 of 3 |
| T1 | Tester `e2e/parts-hover.tester.spec.ts`: O6 case, select A's east wall, frame it, hover Surface row then Outdoors row in perspective and ortho: probe rectangles are x=4, y 2.5..3 and y 0..2.5, z 0..3 | pass |
| T2 | Same spec: Outdoors hover adds more than 300 cyan (0x00e5ff) pixels to a real screenshot in both projections, and the overlay shows over the yellow selection outline | pass |
| T3 | Same spec: moving the pointer off the Inspector clears the probe and the cyan pixels | pass |
| T4 | Same spec: selecting another surface while hovering clears it | pass |
| T5 | Same spec: after all hovers, exactly the 3 draws can be undone (hover adds no history step) | pass |
| T6 | Undo clearing the highlight | covered by developer E3 (nudge B, hover, `edit.undo`, probe null) and unit U3; both pass |

Commands (in the clone):
- `npm run typecheck`: clean. `npx eslint src e2e`: clean. `npx prettier --check e2e`: clean. `npm run build`: ok.
- `npm test -- --maxWorkers=1`: 142 files, all tests passed (2240 at the time).
- `npx playwright test e2e/<spec>.spec.ts --project=chromium` for `parts-hover`, `parts`, `perf`, and the tester spec: all pass.

Perf (50 rooms, Chromium): drag pointermove median 0.30 ms, p95 1.20 ms, max 2.20 ms (limit 8 ms);
nudge median 1.30 ms, p95 3.00 ms, max 56.4 ms (one outlier, limit 8 ms applies to the median);
ghost pointermove median 0.60 ms, p95 1.80 ms; orbit frame interval median 16.7 ms (report only).

## Mutation checks (each reverted afterwards)

| Mutation | Expected failure | Observed |
|----------|------------------|----------|
| Drop `selection !== lastSelection` in `partHighlight.ts` | selection-change unit test fails | `is cleared by a selection change` and the SceneSync `is cleared with the model...` test failed |
| `result.parts[i + 1]` in `PartsList.hover` | e2e Surface/Outdoors assertion fails | `parts-hover.spec.ts` perspective test failed (Expected/Received differ on the Surface row), tester spec failed; PartsList unit tests (2) failed |
| Call `record(...)` (history) from `setPartHighlight` | AC1 unit test fails | `is cleared by a model change and by undo, and adds nothing to store or history` failed |
| Call `commitState({...getState()})` (store) from `setPartHighlight` | AC1 unit test fails | same test failed (state identity changed) |

## Acceptance criteria

1. Not in store, history or file: U3, E3 (rooms JSON unchanged by hover), T5, mutations 3 and 4. Covered.
2. Part rectangles shown on the surface in both projections, cleared on leave: E1, E2, T1-T3. Covered.
3. Perf unchanged: P. Covered.

## Observations (not failures)

- The overlay is lifted 5 mm along the outward normal and is depth-tested. For the Surface row
  in the O6 case the part lies inside room B as seen from outside (B's walls occlude it), and from
  inside room A the wall hides it, so only a sliver at the edge shows in `hover-*-surface.png`.
  The probe rectangles are right; the Outdoors part is clearly visible (`hover-*-outdoors.png`).
  This matches D65 ("a few millimetres in front of the surface"); the owner may notice it.
- The handoff is accurate. The branch name in the card header (`wt/t_51031392`) differs from the PR branch; I pushed with `git push origin HEAD:feat/t36-part-hover`.

## Exact-head CI

Recorded on the card and in the PR body Verification section after the push (a report commit
would change the head and rerun CI).

## Uncovered criteria

None.
