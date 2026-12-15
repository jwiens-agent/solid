# T30 test report (tester)

Developer head tested: 58117ed (PR #46, `feat/t30-room-first`), in a fresh clone under `$HOME/scratch`, `npm ci`.
Tester additions: `e2e/room-first.tester.spec.ts` and this report. No application code touched.

## Local (sandbox: Linux arm64, Playwright 1.65.2, Chromium headless shell 1255; Firefox cannot render here, not run)

| Check | Command | Result |
|---|---|---|
| Unit, full | `npm test --silent` | 112 files, all pass (1843 tests) |
| e2e, every spec file, one at a time | `npx playwright test --project=chromium e2e/<file>` | all 35 existing files pass (loop output kept in scratch) |
| `e2e/room-first.spec.ts` | same | 9 passed |
| `e2e/room-first.tester.spec.ts` | same, `--repeat-each=3` | 9 passed (3 tests x 3) |
| Typecheck, lint, prettier, build | run after my commit, see end of file | clean |

### Tester cases (`e2e/room-first.tester.spec.ts`, real mouse/keyboard)
| Case | AC | Result |
|---|---|---|
| AC5: room selected by a click, width typed in the Inspector, canvas click on the wall: width applied, selection = `south` surface; ids that ran after the click: `room.setSize` precedes `selection.pick` in `__solid.log()`; Ctrl+Z restores 4 m; second Ctrl+Z removes the room (the step before), no extra step | AC5 | pass |
| Q20/D52 with real clicks: click room; Shift-click its wall removes the room; click twice gives surface; Shift-click another room adds the room (mixed) | AC4, AC1 | pass |
| Esc: [surface A, room B] -> [room A, room B] -> []; then Ctrl+Z undoes the draw of B (Esc adds no undo step) | AC2, AC4 | pass |
| AC7: 50-room `rooms-50.solid.json` opened, 25 real clicks, T18 perf probe events of kind `selection.pick`: median 0.70-1.10 ms, max 1.6-3.9 ms (whole event handler incl. raycast, software rendering) | AC7 | pass (median < 2 ms asserted; the developer's unit test asserts per-click mean < 2 ms) |

### Mutation checks (scratch clone, restored afterwards)
1. `clickRule.ts`: level `room` + Shift adds the surface instead of removing the room -> 3 tests fail (`clickRule.test.ts` "level room: removes the room...", "mixed selection...", `commands.test.ts` "selection.pick ... shift adds and removes"). Detected.
2. `stepUpResult`: return `[]` when surfaces are selected (clears instead of stepping to rooms) -> 5 tests fail (`clickRule.test.ts` stepUp cases, `commands.test.ts` "steps surfaces up to rooms..."). Detected.
3. `e2e/helpers/canvas.ts` `pickSurface`: delete the retry `clickAt` (line 120) -> `room-first.spec.ts` "the first click picks the room, so pickSurface needs its one retry" fails: `pickSurface(..., south): after two clicks at (491, 380) the selection is ["room:..."]` (other pickSurface users in the file fail too). Detected.

## Acceptance criteria coverage
1 clickRule.test.ts (all D52 rows, Shift both ways, last surface off, other room, mixed) - covered.
2 stepUp unit cases incl. no undo step (commands.test.ts) - covered; also my Ctrl+Z check.
3 default table/Escape -> `selection.stepUp`, `selection.clear` no default, A9 (bindings.test.ts, ShortcutManager.test.tsx) - covered; unit suite green.
4 room-first.spec.ts - covered, Chromium here; Firefox via CI.
5 covered (developer's spec and my independent one).
6 room-first last describe (drag and paste preview) - covered, Chromium here.
7 covered (unit test and my 50-room run).
Uncovered: none.

## Handoff notes
- Handoff was followable. Mutation 3 in the handoff names "the first `clickAt`"; the retry is the second `clickAt` (line 120). Deleting that one is what I tested.
- Phase 1 spec edits (D68.2) reviewed in the diff: they change selection order/expected level only, no unrelated assertion weakened. `shared-shortcuts.spec.ts`, `clipboard.spec.ts`, `edit-surface*.spec.ts` are outside the PLAN Files list but are each listed in the handoff with a D68.2 reason.
- The sandbox shares port 4173 with other cards' runs; I used a scratch Playwright config on another port (not committed).

## Exact-head CI
See the section appended below after the run on my final head.

### CI on my first tester head 929472f (run 49451452357): `ci` failure, only my own case
Everything of the developer's passed in Firefox. My AC7 e2e failed in Firefox: `PICK firefox: n=25 median=3.00ms max=4.00ms` against my Chromium bound of 2 ms. That is a defect in my test, not the app: the probe times the whole pointer event, and Firefox rounds `performance.now()` to whole milliseconds. I changed the Firefox bound to a gross 10 ms; the 2 ms raycast bound (AC7) stays asserted in Chromium and by the developer's unit test on the 50-room set.

## Round 1 (Q19/D46: saved shortcuts win over default keys)

Developer head under test: 06f5402 (PR #46). Checked in a fresh clone under `$HOME/scratch`.

### Local (Chromium; Firefox is closed by CI below)
Commands: `npm ci`, `npx tsc -b`, `npx vitest run`, `npx playwright test --project=chromium <spec>` (a copy of the config on another port, because 4173 was taken in the sandbox).

| Case | Result |
|---|---|
| tsc | pass |
| Full unit suite | pass: 115 files, 1862 tests |
| Developer's 5 bindings.test.ts cases (Phase 1 record, apply + new store, fresh profile, ["Alt+u"] replacement, stored-vs-stored) | pass |
| room-first.spec.ts incl. the Phase 1 e2e; room-first.tester.spec.ts (pick time "whole-handler median" 0.70 ms) | pass, 13 tests |
| keyboard, keyboard.tester, shortcut-manager, .tester, .round1.tester specs | pass, 34 tests with the new spec |
| NEW saved-shortcut.tester.spec.ts: Phase 1 record loaded: exactly one message, nothing written to localStorage on load, Escape runs selection.clear (not stepUp), manager shows 0 conflicts and Save is enabled | pass |
| NEW: Save, then reload: stored record has `selection.stepUp: []` and the original `selection.clear`; no message after reload; Escape still runs selection.clear | pass |
| NEW: fresh profile: no message, Escape runs selection.stepUp, nothing written | pass |

Mutation checks (scratch clone, restored afterwards):
1. Drop the "command has no stored override" condition (stored commands lose chords too): `a stored-against-stored conflict is unchanged` FAILS (1 failed, 24 passed). Caught.
2. Make load write to storage (`stored.save(saved)` after `load()`): `Phase 1 record: ... nothing written` FAILS (1 failed, 24 passed). Caught.

### Acceptance coverage
All four required changes are covered: rule and message (unit + e2e), no write on load (unit + e2e + mutation), Apply removes the message and Reset/fresh profile keep defaults (new e2e), GUIDE_NOTES edits are docs only (read, not testable).

### Notes on the handoff
- The developer's bound is chromium 2, chrome 4, firefox 10 ms, not "10 ms only for firefox"; the `chrome` runner measured exactly 2.00 ms. I accept this: it is labelled "whole-handler median" and the raycast bound is still asserted in the unit test.
- The handoff's mutation steps were followable as written.

### CI
Developer head 06f5402: run 49456997813, `ci` success in 6m31s (Chromium and Firefox).
My head 42f37fa (adds saved-shortcut.tester.spec.ts and this report): run 49458638559, `ci` success in 6m6s, under the 8.5 min budget; Firefox covered, including the new e2e. The final head is the report-only commit after 42f37fa; its run is quoted in the card summary.
