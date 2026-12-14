# Phase 1 acceptance (T19)

This file records the Phase 1 acceptance walk: each acceptance criterion in `SPEC.md` (A1 to A14, A6.1 and A13.1), the tests that cover it, the results, and the owner's manual checklist for the Mac.

## 1. What the numbers are for

- **Head tested:** `main` at `6fcf9fa` ("Merge pull request #39 from jwiens-agent/feat/t28-canvas-focus"). All of T1 to T18 and T20 to T28 are merged there. This document changes only `*.md` files, so it does not change any result.
- **Run on:** 2026-12-11, in the agent sandbox (Linux container, Node 24, Firefox headed under `xvfb-run`, Playwright's bundled Chromium headless).
- **Unit tests:** `npm test`: **110 files, 1807 tests, all passed.**
- **e2e Chromium:** 177 tests, **177 passed.**
- **e2e Firefox:** 177 tests, **176 passed, 1 failed**, the same one in three runs (and in a re-run alone). It is `e2e/clipboard.spec.ts:125`, "AC3: keyboard and toolbar paths give the same project for every operation". The test loops over six operations, reloading the page twice for each. Playwright reports "Target page, context or browser has been closed", and the debug log shows `pw:browser ... signal=SIGKILL`: the sandbox kills the Firefox process (the container has about 6 GB, and this test is the heaviest on reloads). It is not an assertion failure, but I have **not** shown that it is only the sandbox. The same test passed in CI (below). Marked **sandbox: FAIL (browser killed)** in the table. The tester re-ran it alone (`docs/tasks/t_45590851/TEST_REPORT.md`) and got the same SIGKILL.
  - **A6 Firefox closure rule (architect decision):** the failure is an environment failure, not an assertion failure. `e2e/clipboard.spec.ts` has not changed since T15b, and it passed in Firefox CI at both `2af6364` and `78ac822`. Those two CI runs (named below) are accepted as the automated evidence that closes A6 for Firefox. The first CI run of the next code PR runs it again on the merged state. The sandbox FAIL stays visible in the table and is not hidden.
- **Port note:** port 4173 was in use in the sandbox, so the e2e runs used a copy of `playwright.config.ts` with port 4199. Nothing else differs.
- **CI:** CI runs on pull requests only, so **no CI run exists for the merge commit `6fcf9fa` itself**. The two runs that cover it:
  - T18 PR #36, head `2af6364`: run 48705105740, success. 1782 unit tests, Firefox 171, Chrome 171.
  - T28 PR #39, head `78ac822` (the last commit of that branch): run 48707428827, success. 1796 unit tests, Firefox 172, Chrome 172. This branch was cut before T18 merged, so it does not run T18's tests.
  - Neither run is the merged state, so the sandbox run above (1807 unit, 177 e2e) is the only run of everything together. The counts are consistent: each CI run lacks the other task's tests. This PR is docs only, so CI skips it and gives no run either.
- "Pass" in a row means the named tests passed in the runs above. Where a row says otherwise, it says so.

Column keys: **FF** = sandbox Firefox, **Cr** = sandbox Chromium, **CI** = the Chrome and Firefox runs above (both pass).

## 2. The acceptance table

| Row | Criterion | Covering tests | FF | Cr | CI | Owner check (section 4) |
| --- | --- | --- | --- | --- | --- | --- |
| A1 | Draw a box room at a height; six surfaces typed automatically | `e2e/draw.spec.ts` AC1, AC3; `src/model/surfaces.test.ts` S1 ("single room"); T11 AC1 | pass | pass | pass | O1 |
| A2 | Shared walls become internal; a room on top turns the lower roof into a ceiling | `e2e/draw.spec.ts` AC2; `e2e/draw.tester.spec.ts`; `src/model/surfaces.test.ts` F1, ST1 to ST4; **T24** `e2e/draw-ground.spec.ts` AC3 (a first press on a roof stacks) | pass | pass | pass | O1, O6, O10 |
| A3 | Override a type; survives edits and undo/redo; reset | `e2e/inspector.spec.ts` AC1, M1; `src/model/surfaces.test.ts` "overrides"; `src/model/ops.surfaces.test.ts` | pass | pass | pass | O6 |
| A4 | Drag a surface, snapped; arrows nudge 1 and 10 steps | `e2e/edit-surface.spec.ts` AC1 to AC6, AC8, AC9; `e2e/edit-surface.tester.spec.ts`; `src/model/ops.test.ts` | pass | pass | pass | O1 |
| A5 | `s` `r` selects the whole room | `e2e/selection.spec.ts` AC2 ("s r selects the whole room") | pass | pass | pass | O1 |
| A6 | Copy, cut, paste, undo and redo from the keyboard and the GUI give the same result | `e2e/clipboard.spec.ts` AC3 to AC7; `e2e/clipboard.tester.spec.ts`; `e2e/keyboard.spec.ts` AC1 | **FF sandbox: FAIL, AC3 (browser killed by the sandbox, see section 1); the other clipboard tests pass. Closed for A6 by the Firefox CI runs at `2af6364` and `78ac822` (section 1)** | pass | pass | O1, O2 |
| A6.1 | Paste in place exact; at cursor shows a ghost until a click; adjacent uses arrows or a cycle key; Esc cancels both. **T28:** keys return to the app after a canvas click, and the AC5 orbit check also compares the view direction | `e2e/clipboard.spec.ts` AC4; `e2e/paste-preview.spec.ts` AC1 to AC5, AC7, AC10; `e2e/paste-preview.tester.spec.ts`; `e2e/focus.spec.ts` (T28 AC1 to AC3); `src/clipboard/strategies/strategies.test.ts` | pass | pass | pass | O1, O4, O11 |
| A7 | Rebind undo, copy and `s r` to both kinds of shortcut; new work, old do not; survive reload and export/import | `e2e/shortcut-manager.spec.ts` AC1; `e2e/keyboard.spec.ts` AC4; `e2e/shortcut-manager.tester.spec.ts` | pass | pass | pass | O2 |
| A8 | Combo behaviour (R3.3): runs at once when unique, Enter runs a complete match, Esc and Backspace, panel shows candidates | `e2e/keyboard.spec.ts` AC2; `e2e/keyboard.tester.spec.ts` T-AC2; `packages/keymap/test/matcher.test.ts` (T4 AC1 to AC12) | pass | pass | pass | O2 |
| A9 | Conflict in one context shown; same keys in two contexts allowed, both listed with contexts, each runs only in its own | **T3 AC5** `packages/keymap/test/conflicts.test.ts` (`findConflicts`); **T4 AC13** `packages/keymap/test/keymap.contexts.test.ts`; **T8 AC8** `src/keyboard/dispatcher.test.ts` ("a command with a context but no defaults") and `src/keyboard/bindings.test.ts`; **T16 AC2** `e2e/shortcut-manager.spec.ts` ("Ctrl+Y ... conflicts") and **AC7** `src/ui/shortcuts/ShortcutManager.test.tsx` ("T16 AC7"); **T15b AC6** `e2e/shared-shortcuts.spec.ts` AC6 and **AC9** `e2e/shared-shortcuts.spec.ts` AC9 (PageUp) | pass | pass | pass | O9 |
| A10 | Middle pan, Shift+middle orbit, wheel zoom; rebindable; plain left/right refused; orbit about selection; cube | `e2e/navigation.spec.ts` (defaults, wheel, plain drags, rebinding, K12); `e2e/preferences.spec.ts` (rebind, refusal, conflict, capture); `e2e/selection.spec.ts` AC4 (pivot); `e2e/view.spec.ts` (cube); **T24** `e2e/draw-ground.spec.ts` AC5 (rebinding through Preferences); **T27** `e2e/prefs.spec.ts` "gestures stored before T24" (overrides kept, `Alt+left` orbits) | pass | pass | pass | O3 |
| A11 | `packages/keymap` builds and tests alone, no imports from solid | `npm run test:keymap` (27 files, 549 tests); `npm run check:keymap`; ESLint boundary rule; `npm run build -w @solid/keymap && npm test -w @solid/keymap` | pass (run in the sandbox, no browser) | n/a | pass | none |
| A12 | Every GUI action and shortcut goes through the command API; unit tests cover it; real-browser checks | `src/core/*.test.ts`, `src/keyboard/*.test.ts`, `packages/keymap/test/**`; `e2e/commands.spec.ts`; `e2e/keyboard.spec.ts` AC1 (both sources are logged); review of every PR | pass | pass | pass | none |
| A13 | Save, reload, open: same model; units, grid and snap persist as preferences; an opened project keeps its own | `e2e/file.spec.ts` AC2 to AC5, AC9; `e2e/file.tester.spec.ts` (T25 Open asks first); `e2e/prefs.spec.ts`; `e2e/preferences.spec.ts`; `src/features/file/commands.test.ts`; **T25** `e2e/file.tester.spec.ts` AC3 and AC4; **T24/T27** `e2e/prefs.spec.ts` | pass | pass | pass | O5, O10 |
| A13.1 | Boundary condition per surface; partners and overlap including partial walls; kept correct by move, resize, delete, undo; north angle and site survive save and open | **T6 AC7** `src/model/surfaces.test.ts` (F1, P1, P2, C1 to C3, R3, T2); **T7 AC8 and AC9** `src/model/ops.surfaces.test.ts` ("random sequences", "undo and redo restore the derived surfaces"); **T14 AC6 and AC7** `e2e/inspector.spec.ts` AC6 and AC7; **T15a AC8** `e2e/clipboard.spec.ts` AC8; **T17 AC9** `e2e/file.spec.ts` AC9 and `src/model/project.test.ts` (T17 AC8); **T22 AC4** `e2e/project-settings.spec.ts` AC4 ("Ctrl+S, reload, Open the download"); also `e2e/inspector.tester.spec.ts` AC6 to AC8 and `e2e/project-settings.tester.spec.ts` | pass | pass | pass | O6, O7, O8 |
| A14 | CI green; owner guide updated | CI runs listed in section 1 (green); `docs/OWNER_GUIDE.md` (this task); README; T26 `packages/keymap/README.md` (known limits) | n/a | n/a | pass (see section 1) | O1 to O11 |

Notes:

- The T-numbers (AC n) are the acceptance criteria of that task in `docs/PLAN.md`. The test files are the ones in the repo at `6fcf9fa`; a test is named by file and by the AC or title shown in the Playwright list.
- Responsiveness with 50 rooms (T18, `e2e/perf.spec.ts`, `src/testing/perf.test.ts`) passed in both browsers. Those tests measure main-thread time in software WebGL. They do not replace the owner's feel check (O1, T18 AC4).
- T27 is covered in the A10 and A13 rows, T28 in the A6.1 row, and T26 (the keymap README limits, `packages/keymap/README.md`) in the A14 row (documentation).

## 3. Checks outside the browser runs

| Command | Result at `6fcf9fa` |
| --- | --- |
| `npm ci` | passed (clean install) |
| `npm test` | 110 files, 1807 tests, all passed |
| `npm run build` | passed |
| `npm run typecheck` | passed |
| `npm run lint` (ESLint and prettier) | passed |
| `npm run test:keymap` | 27 files, 549 tests, all passed |
| `npm run check:keymap` | passed ("imported @solid/keymap 0.0.0", no dependencies) |
| keymap package exports vs `packages/keymap/README.md` | 28 exports, 28 headings, none missing, none extra (checked by script; `packages/keymap/test/readme.test.ts` also runs in `npm test`) |

`npm run lint` was re-run on this branch after the docs were written (see the commit).

## 4. Owner's manual checklist (O1 to O11)

Run on the Mac in current Firefox and Chrome. **Nothing here is checked by the developer or the tester.** Fill in the boxes yourself. Write what you saw next to each box.

Start with `npm run dev`. For O1, open `e2e/fixtures/rooms-50.solid.json` with `Ctrl+O`.

- [x] **O1. 50 rooms (R4.6, T18 AC4).** Open `e2e/fixtures/rooms-50.solid.json`. Draw, stack, drag a wall, nudge with the arrows, copy and paste in all three modes, undo and redo, and orbit and pan with the middle button. Is there any visible lag? Judge smoothness of orbit and pan on your Mac (owner decision B on T18).
  Firefox:
  all work as expected with no lag. but I notice the dragging seems unavailable for room. I want them to be draggable, but only when in a cardinal view orientation e.g. in plan view, where dragging is locked to x/y, front view where dragging is locked to x/z. also noted that when dragging/nudging objects go out of alignment and there is no easy way to realign with everything snapping to the grid. I can think of a few solutions but I'd like your suggestions first.
- [x] **O2. Mac keys (D6, Q1).** Do `Option` and `Shift` shortcuts work as bound? Do the Mac delete key (Backspace) and fn+delete both delete a room? The defaults use Ctrl, not Cmd: do they work? In the shortcut manager (`k m`), does binding a Cmd shortcut work? Optional, to close A6 on the Mac's Firefox: `npm run e2e:firefox -- e2e/clipboard.spec.ts -g AC3`.
  Firefox:
  shortcuts do work as expected.
- [x] **O3. Mouse gestures (R4.4, K10).** Do middle-button pan, Shift+middle orbit and Ctrl+middle zoom work with your mouse? In Preferences (`o p`), set orbit to `Alt+Right` and pan to `Shift+Left`: do they work, with no context menu? Is a plain left or right click refused?
  Firefox:
  this works as expected except zoom works with and without ctrl.
- [x] **O4. Paste previews (D25).** `Ctrl+Shift+V` and `p a`: does the ghost follow smoothly? Do the arrows, PageUp, PageDown and Tab pick the side you expect? Do Enter, a click and Esc behave as expected?
  Firefox:
  works as expected
- [x] **O5. Preferences (R6.3).** Set SI units and a 0.5 m grid, reload: does a new project start with them? Open an older IP project: does it keep IP and its own grid?
  Firefox:
  yes a new project starts with whatever units and grid were set in the last opened project. old projects open with their original settings
- [ ] **O6. Boundary conditions (A13.1, R5.13).** Draw room A, room B sharing only part of A's east wall, and room C on top of A. Select A's east wall: does the Inspector show "Surface" and B's west wall as a partial partner with a sensible overlap? Do A's floor, C's floor and C's roof show Ground, Surface and Outdoors? Move B away, resize A, delete B, and undo each: do boundary conditions and partners follow? Is the wording clear enough to explain a partly shared wall?
  Firefox:
  drawing rooms make me realize that we need orthgraphic view settings to be available. A's east wall does indicate partial overlap, but it does not indicate the difference in adjacency. Where it boudary both should appear with their respective area. I also notice that the walls get named e.g. "west wall", but let's be careful to not be strict on that, because in the future we need to allow rooms to be composed of any number of surfaces. let's name them "floor 1, 2, 3..", "wall 1, 2, 3..." etc. I'm noticing that I really want a single click to default to selecting the room not the surface. Once a room is selected, I like the current sidebar selection for surfaces, but also want to be able to select the surfaces of active rooms with additional single clicks. Boundaries and undo all work as expected.
- [ ] **O7. Project settings (R6.4).** `p s`: enter a north angle and your site, save, reload and open the file: are the values there? Does one `Ctrl+Z` undo a settings change? Does the dialog make clear that Phase 1 stores these only for a later EnergyPlus export?
  Firefox:
  all work as expected
- [ ] **O8. Interface notes (R7.3, R7.4).** Read `docs/ENERGYPLUS_INTERFACE.md` and `docs/FLUID_INTERFACE.md`. Do they match your direction on loads (monthly heating and cooling design days, time series per room)? Which heating design-day option should the loads phase start with?
  Answer:
  for E+ open questions:
  1. Constructions are editable and composed of layers of materials. There should be a default set generated based on ASHRAE 90.1 minimum requirements but this can be done in a later phase.
  2. Each room object should contain this data, and it should also be available via template. Ventilation should not be a part of this as we exclusively want to calculate room loads. Supply air and air conditions are either supplied by the room data or by the fluid simulation. 
  3. 0.5mm tolerance is acceptable. Overlapping room volumes should cause an error before a calculation, but boolean tools should be provided allowing the user to add or subtract rooms from one another.
  4. Foundation is fine, we can go deeper later if needed.
  5. proposal accepted
  6. proposal accepted
  7. agree
  for fluid section 4
  1. fluid is intended to run on a per timestep basis. For the design case (from sizing) it will use the idealized load data from solid to identify peak room, zone, and system loads. After that, the sized system is simulated against the solid model where each timestep will calculate the load, simulate the fluid system, and pass back the results for solid to start the next timestep. 
  2. agree
  3. fluid will have a tool for assigning solid's rooms to room components. a fluid room can also have a scheduled load. There should be a check button to see if there are any changes causing mismatch with options to delete or update item.
  4. fluid converts
  5. average over the step. step length is variable from 1min to 1 hour.
  6. both per room per day
  7. Fluids inherits them from solid, but they can be overridden.
  8. agree
  9. Room is the lowest level component in both solid and fluid. Eventually we will combine those rooms in to HVAC control zones. There will be no official designation of "space" but it will generally mean the same thing as "room"
  10. provide a recommendation
  11. weather and design day data will simply be provided via .epw and .ddy. heating design days may get a special format if they don't exist in ddy by default, but it will be analogous.
  12. full series
- [x] **O9. Shared shortcuts (R3.9, A9).** `k m`, search by keys for `ArrowLeft`: do you see both "Nudge left" (Global) and "Paste side left (west)" (Paste preview)? Is it clear that sharing a key across contexts is fine and the same key twice in one context is a conflict? Bind `PageUp` to "Nudge up" as well: does `PageUp` nudge normally and still move the ghost above during paste adjacent?
  Firefox:
  yes
- [x] **O10. Ground modifier and Open (Q17, Q18, K17).** Draw a room, then start a new box on its roof near an edge: does it stack? Hold `Option` on the first press over the roof: does the box start on the ground? Make an edit, then Open a file: are you asked first, and does Cancel keep your work?
  Firefox:
  yes to all
- [x] **O11. Canvas focus and the paste ghost (D47, D50, K18).** Select a room, type a width in the Inspector, then click the room on the canvas and press an arrow key: does the room nudge, rather than the key going into the field? Do the same after picking a surface type in the list. Then start a paste at cursor (`Ctrl+Shift+V`) **in Firefox** and hold the mouse still over the canvas for a few seconds: does the ghost stay under the pointer? If it jumps, flickers or vanishes, tell the architect (K18).
  Firefox:
  after typing a new width into the field and immediately clicking the selected room, a surface is selected, the width field is deselected, and the new width is applied all at once. When the single-click to select a room is updated I expect this to behave as expected. when ghost pasting the ghost does not move and follows the cursor as expected, but it is generated at an offset from the original object which is what I would have expected

Also (T18 AC4): during O1, on the 50-room fixture, drag a wall, nudge, start a paste ghost, and orbit and pan. Note whether any of them feels slow.
None of these feel slow.

## 5. Known limits

- During a surface drag the selection highlight stays at the wall's stored position until release (D50, T13 N3).
- A hand-edited preferences record with an invalid `drawOnGround` gives two contradicting messages (T27 D1). The app never writes such a record.
- A partly shared surface is not split in Phase 1 (R5.13).
- A spurious Firefox `pointerleave` may clear the cursor under xvfb (K18). It is unproven and is item O11.
- The sandbox cannot show desktop effects on `Alt` or `Ctrl` clicks (K10, K17). Only O3 and O10 on the Mac can.
