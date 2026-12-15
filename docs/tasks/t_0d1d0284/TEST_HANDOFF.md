# T35 test handoff

Branch `feat/t35-parts`. Display-only; no store, history or file change.

## Setup
```
cd <scratch copy of the branch>
npm ci
npm run typecheck && npm run lint
npx vitest run --maxWorkers=1
npx playwright test e2e/parts.spec.ts --project=chromium --workers=1
```

## Test cases
| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| 1 | Lone wall | `src/model/parts.test.ts` "a lone wall" | one Outdoors part, whole area | 1 |
| 2 | Fully shared wall | A and B face to face | one Surface part naming B · Wall 4 | 1 |
| 3 | B against part of A | B 1 m deep against A's 3 m wall | Surface 3 m² + Outdoors 6 m², sum = 9 within 1e-9 | 1 |
| 4 | Two partners | B and C on one wall | two Surface parts + Outdoors 12 m² | 1 |
| 5 | Floor over a below-grade room | A at base 0 over half-width B at base -3 | Surface (Ceiling 1) + Ground | 1 |
| 6 | Overlapping partners | B y0..3, C y2..5 on A's 6 m wall | `overlapping` true; parts 9, 9, exposed 3 (union 15) | 1 |
| 7 | exposedBoundary move | Phase 1 `surfaces.test.ts` etc. untouched and passing | pass | 2 |
| 8 | Display sums | `PartsList.test.tsx` loop, IP and SI | displayed parts sum to displayed total within 0.01 | 3 |
| 9 | Note replaces total | overlapping partners | `parts-note` "Parts overlap because rooms overlap", no `parts-total` | Q24 |
| 10 | O6 e2e | `e2e/parts.spec.ts` | A's east wall: Surface part "<B> · Wall 4" + Outdoors, total = wall; after nudge and undo correct; A's floor Ground, C's floor Surface | 4 |

Edge cases: touching (not overlapping) partners give no note; a floor above base 0 is Outdoors, not
Ground; the Parts heading is a `<p>`, not a heading role, so Phase 1 `names.spec.ts` (one heading in
the panel) still passes.

## Existing specs edited
None.

## Full suite
`npx vitest run --maxWorkers=1`: all pass (count not pinned). Run e2e per spec in Chromium
(`--workers=1`). Firefox and whole-suite via exact-head CI.

## Developer-side notes
This sandbox's `/tmp` was 100% full (other cards' leftovers), so Chromium crashed intermittently
("Target crashed") in `edit-surface`, `paste-preview`, `selection` with several workers; with
`--workers=1` and a rerun, `parts`, `inspector`, `names` and `selection` pass; remaining failures
were all crashes, never assertion failures. Firefox not run here.

## Round 2 fix
When partners tile the whole surface (no exposed part), PartsList now shares rounding by largest remainder: rows add up to the total and each row is within one last digit of its own value. PartsList.test.tsx tightened (exact sum with an exposed part; new tiling case in IP and SI).

## Round 1 (display rounding of the exposed row)
`displayAreas` now shares rounding by largest remainder for every non-overlapping result with more than one part (the exposed-residual branch is gone). Each row is floor or ceil of its own value; rows sum exactly to the total. Single-part, Q24 overlapping and `parts` order are unchanged.

Regression test: `PartsList.test.tsx`, "five 2.3351 m partners on a … m wall" (4 cases). Wall A x[0,4], 3 m high, five full-height 2.3351 m partners from y=0; wall 14 m and 11.6805 m; SI and IP.
Expected rows: 14 m SI `7.01, 7.01, 7.01, 7.00, 7.00, 6.97` (42.00 m²); 14 m IP `75.41, 75.41, 75.40, 75.40, 75.40, 75.06` (452.08 ft²); 11.6805 m SI `7.01, 7.01, 7.01, 7.00, 7.00, 0.01` (35.04 m²); 11.6805 m IP `75.41, 75.41, 75.40, 75.40, 75.40, 0.16` (377.18 ft²).
Old code check: `git stash push src/ui/inspector/PartsList.tsx && npx vitest run src/ui/inspector/PartsList.test.tsx; git stash pop` fails 4 of 12 (exposed row 6.95 / 75.08 / −0.01 / 0.18 instead). With the fix: 12 pass.
Run: `npm test --silent`, `npx playwright test e2e/parts.spec.ts --project=chromium`.
The tester spec now writes screenshots to the test output folder, not docs/.

## Round 2 (Q24: any real partner overlap shows the note)

Setup: `cd <worktree>; npm ci`. Full suite: `npm test` → 140 files, 2224 tests pass. Also `npm run typecheck`, `npm run lint`, `npx playwright test --project=chromium e2e/parts.spec.ts` (3 pass).

Change: `crosses()` in src/model/parts.ts now uses `OVERLAP_MIN = 1e-9` m (both axes) instead of `EPS`. Partner discovery, stored `Partner.area`, union and exposed area are untouched.

Cases, A = `box(0,0,4,5,0,3)`, wall `east`, partners `box(4, i*d0, 4, depth, 0, 3)`, d0 = 0.928632, i = 0..4:
- (a) depth 0.929032 (0.4 mm overlaps): `overlapping === true`; each part keeps its own partner area; rendered IP shows "Parts overlap because rooms overlap" and no Total. Tests: parts.test.ts "case a", PartsList.test.tsx "round 2 case a".
- (b) depth 0.928632 (touching): `overlapping === false`; IP Total 161.46 ft², rows 29.99 ×4, 29.98, 11.52 in data-part-index order (sum 16146 cents). Tests: "case b" in both files.
- (c) `box(4,0,4,1,0,1.5)` + `box(4,1,4,1,1.5,1.5)` (corner only): `overlapping === false`. Test: parts.test.ts "case c".

Measured by me:
- With the old `> EPS` crosses(), parts.test.ts case (a) FAILED ("expected false to be true"); with the fix, 12/12 pass.
- Mutation `> 0` (no tolerance): all 12 still pass. (b) and (c) do not fail on it, because the rects are rounded with `round6`, so touching and corner contacts intersect by exactly 0. So `> 0` is equivalent in tests; 1e-9 only guards float noise.
- Round-0 regressions and Phase 1 surface tests are unchanged and pass.
