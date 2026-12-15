# T31 test report (tester)

Head under test: c734d8f (developer). Fresh clone under `$HOME/scratch`, `npm ci`. Result: **PASS** (see the weakness noted under AC2).

## Local (sandbox: Linux, node 20+, Playwright 1.65.2, Chromium 1255 headless shell; Firefox 1572 installed but cannot render here, so Firefox runs only in exact-head CI)
Commands: `npm run typecheck`; `npx eslint src e2e`; `npm test --silent`; `npm run build`; per file `npx playwright test -c pw.sandbox.config.ts --project=chromium e2e/<file>.spec.ts` (scripts in `docs/tasks/t_b2db7b04/tester/`).
- typecheck, eslint, build: clean. Unit: 112 files, 1828 tests, all pass (before my additions).
- e2e Chromium, every spec file run on its own: all pass (names 6, helpers 5, inspector 8, inspector.tester 3, shared-shortcuts 2, paste-preview 7, clipboard 7, draw 9, edit-surface 8, file 8, view 10, perf 5, and every other file in e2e/, no failures, no retries needed).

| # | Case (handoff) | Result |
|---|---|---|
| 1-2 | names.test.ts: D55 names, retype only the word, 200-edit property test (AC1) | pass |
| 3 | no-compass source scan and Inspector render test (AC2) | pass, see weakness |
| 4-7 | e2e names.spec.ts: lone room, stacked Ceiling 1, move/resize/retype/undo, partner row (AC3) | pass |
| 8 | e2e rooms-50 open then save equals fixture, 300 ids (AC4) | pass |
| 9 | Q23 paste labels | pass (only a source check existed; I added a registry-level test) |

### My added tests
- `src/ui/Inspector.tester.test.tsx`: Inspector room panel and all 12 surface panels, text nodes joined by " | " before the compass regex. Passes on the head.
- `src/features/paste/names.tester.test.ts`: registered `paste.side.*` command names are "Paste side left (−x)", "right (+x)", "back (+y)", "front (−y)", and no paste command name or description has a compass word.
- `e2e/names.tester.spec.ts`: AC4 by my own byte-level check: rooms-50 saved with no edits deep-equals the fixture, the saved text contains no generated name (`Wall n`, `Floor n`, ...), and after `room.setHeight` plus `edit.undo` the saved text is byte-identical to the first save and the 300 surface ids are unchanged. Passes.

### Mutation checks (each reverted afterwards)
1. Put "North wall" back in RoomPanel (north row label): `names.test.ts` "no string literal names a surface by compass point" fails, and `Inspector.test.tsx` "lists six rows" fails. My `Inspector.tester.test.tsx` fails too. **The developer's `no compass names` render test still PASSES** (see weakness).
2. Wall 1 = north (south 3, north 1): `names.test.ts` "numbers the walls counter-clockwise from the south" fails (1 failed, 9 passed).
3. Top ignores effective type (always "Roof"): `names.test.ts` fails 2 tests (Roof/Ceiling, retype only the word) and `Inspector.test.tsx` "a partner top reads Ceiling 1" fails; e2e `names.spec.ts` stacked-room test fails (after rebuild).
4. Restore the old normal text `east: '+x, east'` in format.ts: only the exact-text format test fails; the developer's no-compass render test passes; my tester test fails.

## Weakness found (not blocking)
AC2 says the no-compass checks fail if a compass label is put back. The source scan does for "North wall"-style literals. But the developer's render test in `Inspector.test.tsx` reads `container.textContent`, which glues cells together ("…Partners0North wall…", "…+x, eastX"), so `\b` never matches next to a digit or letter. It passes with a compass word in the Inspector (mutations 1 and 4). Suggest the developer join text nodes with a separator as `Inspector.tester.test.tsx` does. A compass word in the "+x, east" form is only caught by the exact-value tests.

## Acceptance criteria coverage
1 names.test.ts (+ mutations 2, 3). 2 names.test.ts source scan, Inspector render tests, my tester test. 3 e2e names.spec.ts. 4 e2e names.spec.ts test 6 and names.tester.spec.ts. 5 full suite: local unit plus Chromium per file here; both browsers in CI (below). No criterion uncovered.

## Handoff notes
- Handoff clone step uses `<branch>`; the branch is `feat/t31-surface-names` on origin (I cloned the worktree branch, same commit).
- Handoff case 9 says "open command palette in paste preview"; no e2e does that, the unit test covers the labels only.
- Edited existing specs listed in the handoff match the diff (helpers.spec, inspector.spec, Inspector.test, format.test).

## Exact-head CI
See the end of this file (filled in after the push).
