# T35 test report (tester, round 1)

Head under test: 1a0ef8c (PR #49). Verdict: **FAIL (AC3 not met in one case)**.

## Local (sandbox; Linux, scratch clone under $HOME, Playwright 1.65.2 Chromium, --workers=1; Firefox not run, cannot render here)
| # | Case | Result |
|---|------|--------|
| 1-6 | parts.test.ts (lone, shared, partial, two partners, floor Surface+Ground, overlapping) | pass |
| 7 | Phase 1 surfaces.test.ts, ops.surfaces.test.ts untouched (git diff vs c51ffc2: empty) and pass | pass |
| 8 | PartsList.test.tsx rows, total, note | pass |
| T1 | parts.tester.test.ts: 300 random layouts, parts sum to wall (or flagged overlapping), exposed rects inside the wall and sum to exposed area | pass |
| T2 | parts.tester.test.ts: displayed sum exact when an exposed part exists (IP, SI) | pass |
| T3 | parts.tester.test.ts: inputs not mutated; whole wall covered by overlapping partners gives no exposed part | pass |
| T4 | parts.display.tester.test.ts: partners tiling the whole wall, displayed sum within one last digit | **FAIL** |
| T5 | parts.display.tester.test.ts: partners plus exposed part, exact display sum | pass |
| T6 | e2e/parts.tester.spec.ts: O6 in SI and IP, rows, areas, total, A floor Ground, C floor Surface, screenshots | pass |
| e2e | parts, inspector, names, selection, edit-surface specs (Chromium, per file) | pass |

Full unit suite (`npx vitest run --maxWorkers=1`): all pass except T4. `npm run typecheck`: clean.

### Failure T4 (AC3: "displayed areas sum to the displayed surface area within one unit of the last digit, IP and SI")
When the partner parts tile the whole surface there is no exposed part to absorb the rounding, so
each partner is rounded on its own. Reproduction (A 4x2x3 m, partners B,C,D,E,F on A's east wall at
y 0-0.5, 0.5-1, 1-1.5, 1.5-2, 2-6 m, all full height), IP:
parts 16.15 + 16.15 + 16.15 + 16.15 + 129.17 = 193.77 ft², total shown 193.75 ft² (drift 2 last digits).
Two partners 0.5 m and 1.5 m on a 2 m wall: 16.15 + 48.44 = 64.59 vs total 64.58 (drift 1, allowed, but
the handoff says the display sums exactly). Existing PartsList test cannot see this (it only tests
layouts with an exposed part). Fix idea: apply the largest-remainder adjustment across all rows, or
adjust the last partner row, when there is no exposed part and no overlap.

### Mutation checks
| Mutation | Test that failed |
|---|---|
| exposed part computed ignoring all but the first partner | parts.test.ts: two partners, overlapping partners, touching partners (3 fail) |
| overlap flag forced false | parts.test.ts overlapping partners; PartsList.test.tsx overlap note |
| each part rounded independently (no exposed adjustment) | **developer PartsList.test.tsx display-sum test still PASSES (6/6)**: its 0.01 tolerance and layouts cannot detect drift. My parts.display.tester.test.ts fails (exact-sum case and tiling case). The developer test should be tightened. |
All mutations reverted (working tree clean before commit).

### Real browser (Chromium, O6: A 4x3x3 m, B 4x1 against A's east wall at y 2..3, C on A)
A east wall, SI: Surface — Room 2 · Wall 4: 3.00 m²; Outdoors: 6.00 m²; Total 9.00 m². IP: 32.29 ft² + 64.59 ft² = Total 96.88 ft² (64.59 is total minus the partner as shown; raw 64.58). A floor: one Ground part; C floor: Surface — Room 1 · Ceiling 1. Screenshots: o6-east-wall-SI.png, o6-east-wall-IP.png in this folder.

## Exact-head CI
See the card/PR: filled in after my push (this report commit changes the head).

## Criteria coverage
AC1 parts.test.ts; AC2 Phase 1 surface tests unchanged and passing; AC3 PartsList.test.tsx plus my T4/T5 (T4 fails); AC4 e2e/parts.spec.ts and my T6. Q24 note covered by PartsList.test.tsx.

## Handoff notes
- "total that sums exactly in IP and SI" is true only when an exposed part exists (see T4).
- Handoff says Inspector.tsx got a one-prop change outside the Files list; accepted as a noted D68 hotspot.
- TEST_HANDOFF mentions no Firefox run; not run here either.

# Round 2 (head b2f8c78, developer fix for AC3 tiling drift)

## Local (sandbox, Linux)
- `npx vitest run src/model src/ui/inspector`: 23 files, 505 tests passed, including my `parts.display.tester.test.ts` tiling case (now passes).
- `npm run typecheck` and eslint on `src`: clean.
- Phase 1 surface test files: no diff against c51ffc2; they pass.
- Mutation re-check: disabling both rounding-adjustment branches (independent rounding) makes 5 tests fail: two tester display tests and three PartsList.test.tsx sum tests (ip, si, tiling). The tightened developer test now catches it. Source restored afterwards.
- e2e unchanged since round 1 (passed in Chromium); only PartsList rounding changed. Firefox and the full suite are covered by exact-head CI.

## Exact-head CI
b2f8c78: run 49496045069, job `ci` completed success in 7m39s. The final report commit's CI result is in the card summary.

## Verdict
AC1-4 covered and passing. PASS.

## Merge of main (T34, b9b70f1)
Merged origin/main cleanly (no conflicts). On the merged tree: typecheck and lint clean, full vitest passed, Chromium parts, parts.tester and inspector specs passed. Exact-head CI of the merge head is in the card summary.

# Round 1 (tester, head under test 45281bf)
Fresh clone in ~/scratch, `npm ci`, new file `src/ui/inspector/PartsList.tester.test.tsx`.

| # | Case | Result |
|---|------|--------|
| R1 | Architect fixture rendered through PartsList, 14 m SI: `7.01, 7.01, 7.01, 7.00, 7.00, 6.97`, total 42.00 m², data-part-index 0..5 in order | pass |
| R2 | 14 m IP: `75.41, 75.41, 75.40, 75.40, 75.40, 75.06`, total 452.08 ft² | pass |
| R3 | 11.6805 m SI: `7.01, 7.01, 7.01, 7.00, 7.00, 0.01`, total 35.04 m² | pass |
| R4 | 11.6805 m IP: `75.41, 75.41, 75.40, 75.40, 75.40, 0.16`, total 377.18 ft² | pass |
| R5 | Sweep (5 partner widths x ~29 wall lengths, SI and IP): every row >= 0, within < 1 last digit of exact, rows sum exactly to displayed total | pass |
| R6 | Tie in fractions: rows still sum to total, earlier part not smaller than later | pass |
| R7 | Single part: row equals total (rounded on its own), unchanged | pass |
| R8 | Q24 overlapping: each row equals the same area rounded alone (SI, IP), unchanged | pass |
| R9 | Developer's PartsList.test.tsx regression (4 cases) | pass |

Mutation: restored the old `PartsList.tsx` (from 73b49b8) in the scratch clone. 11 tests failed (4 developer cases, 4 fixture, 2 sweep, 1 tie); restored the fix afterwards, 21 pass.

Commands (scratch clone): `npx tsc --noEmit -p .` clean; `npx eslint src/ui/inspector` clean; `npx vitest run --maxWorkers=2`: 139 files, 2213 tests pass; `npx playwright test e2e/parts.spec.ts e2e/parts.tester.spec.ts --project=chromium`: 4 passed, twice. The very first Chromium run after install failed `parts.spec.ts:98` (cold start; no repro on 3 later runs, same flake the developer saw). Firefox: via exact-head CI only.

Handoff: clear and correct; the stated old-code failures reproduce. No uncovered acceptance criteria (rows floor/ceil, sum, single part, Q24, part order, GUIDE_NOTES line present).

# Round 2 (tester, head under test 11d37ba, Q24 any positive-area overlap)

Scratch clone under $HOME, `npm ci`, Linux sandbox, Chromium only (Firefox via exact-head CI). Head contains origin/main 1a56122 (`git merge-base --is-ancestor`). Developer's diff touches only parts.ts, parts.test.ts, PartsList.test.tsx and docs/tasks/t_0d1d0284/ (PartsList.tsx untouched).

## Cases (new file `src/ui/inspector/t35.round2.tester.test.tsx`, deriveSurfaces -> surfaceParts -> displayAreas -> rendered PartsList)
| Case | System | Result |
|---|---|---|
| (a) five partners depth 0.929032: overlapping true, each partner part keeps own area, note "Parts overlap because rooms overlap", no Total | IP, SI | PASS |
| (a) IP rows are own areas (30.00 ft² x5) | IP | PASS |
| (b) touching depth 0.928632: overlapping false, Total 161.46 ft², rows 29.99 x4, 29.98, 11.52 in data-part-index order = 16146 cents | IP | PASS |
| (b) touching: total 15.00 m², rows sum 1500 cents, no note | SI | PASS |
| (c) corner-only box(4,0,4,1,0,1.5)+box(4,1,4,1,1.5,1.5): not flagged, no note, total shown | IP, SI | PASS |
Developer's own tests (parts.test.ts cases a/b/c, PartsList.test.tsx round 2 a/b) also pass.

## Mutation checks (parts.ts constant, 33 tests in the three files)
- `> EPS` (0.0005): 4 fail, all case (a) (developer's parts.test, PartsList.test, my IP and SI). PASS as expected.
- `> 0` (no tolerance): 33 pass. (b)/(c) do NOT fail, because rects are round6-rounded so touching contact is exactly 0. Same as the developer's finding; 1e-9 is only a float-noise guard.
- `> -1e-9` (touching counted as overlap): 14 fail, including (b), (c) and the older touching and tiling tests. So (b)/(c) do guard against counting contact.

## Commands and results
- `npm run typecheck`: clean. `npm run lint`: clean (after prettier on my new file).
- `npx vitest run --maxWorkers=1`: 141 files, 2231 tests, all pass (includes round-0 regressions and Phase 1 surface tests, untouched).
- `npx playwright test e2e/parts.spec.ts --project=chromium --workers=1`: 3 passed.

## Criteria coverage
Architect items 1 (crosses, constant, comment), 2 (a/b/c unit), 3 (rendered IP a/b), 4 (GUIDE_NOTES line present), 5 (main merged, ready) are covered. No uncovered criteria.

## Handoff notes
Nothing wrong. The "> 0 would fail (b)/(c)" request does not apply, as the developer said.
