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
