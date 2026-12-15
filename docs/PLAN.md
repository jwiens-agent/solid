# solid: Plan for v1 Phase 1

**Status:** revision 5 (architect), for owner review
**Date:** 2026-12-10
**Inputs:** `SPEC.md` with Spec amendments 1, 2 and 3 (unchanged since revision 3), `README.md`, and `main` at 5bf4672. All tasks except T18 and T19 are merged. T18 is in flight (card t_d41e7153). Revision 5 adds T27 and T28.

**Phase 2 (2026-12-14):** Phase 1 is complete (preserved on `release/v1`, `445ac62`). The Phase 2 plan (editing fixes, T29 to T37) is the part "# Phase 2: editing fixes" at the end of this file. The Phase 1 text below is unchanged history.

This plan turns SPEC §4 and §5 into 29 tasks (rev 4 added T24–T26, rev 5 added T27 and T28). T1 sets up the scaffold and CI. The command API (T2) and the `packages/keymap` package (T3–T5, T20) come next because everything else depends on them. Then the model, user preferences, the app shell, the canvas and navigation, rooms, selection, editing, the Inspector, the shortcut manager, save/open, project settings, copy and paste, a performance pass and the docs.

**Revision 5 (2026-12-10)** records one owner decision from 2026-12-10 (Q19) and the test-only flake fix in PR #35. It also settles the open follow-ups from the assessments of PRs #28 (T13), #32 (T14), #33 (T24), #34 (T15b) and #35. SPEC does not change. What changed:

- **Preferences stored before T24 (Q19 = a, D46).** If stored gesture overrides conflict only with the new *default* `drawOnGround` chord (for example orbit on `Alt+Left`), the load keeps the user's overrides and leaves "Draw box on the ground" unbound, with one status message. Other conflicts keep T21's rule. The record shape, key and version do not change, and loading writes nothing (§3.11). A new task, **T27**, builds it.
- **e2e poll rule (D48).** PR #35 (owner-approved, test-only, outside the plan, merged at 5bf4672) made the e2e pixel and cursor reads poll for up to 10 s and move the mouse again on a null cursor read. §3.7 now makes this the rule for every e2e canvas read.
- **Canvas focus (D47).** T14's design note D3: after a click on the canvas, a text field or a list outside the canvas kept the keys, because the viewport cancels the press's default action. A press on the canvas now blurs a focused element outside the viewport. The height prompt keeps its focus. A new task, **T28**, builds it and also takes T15b's small follow-ups n5 (a unit test for Esc during a paste preview), n6 (strategy typing without `as never`), R1 (an orbit-only camera check) and R2 (a task-doc wording fix).
- **Paste preview wording (D49, T15b DN2).** §3.10, Q10 and K11 now say that view commands **and dialog completion** run during a preview, as the code does.
- **Declined (D50).** No spike on a possible spurious Firefox `pointerleave` (PR #35 design note): it is unproven, seen only under xvfb, and ends at the next mouse move; §9 item 11 asks the owner to watch for it, and K18 records it. T13 N3 (the selection highlight stays at the stored wall position during a drag preview) is a known limit that T19 documents, because `sceneSync.ts` belongs to T18. T15b n2 and n3 are declined.
- **Record fixes.** D38's closure (a partner set moves once per run) and `surface.push`'s argument shape `{ roomId, face, distance }` (§3.2, §3.6) now match the code T13 built. DN1: §4 rule A lists T15b as an owner of `src/main.tsx` and `src/canvas/tools/drawBox.ts`, after the fact.

**Changes to tasks.** Merged tasks do not change. **T18** does not change (it is in flight). **T19** also depends on T27 and T28, and its owner guide covers D46, D47, D49 and the N3 limit. New: **T27** (keep gesture overrides stored before T24) and **T28** (canvas focus and small test gaps). No task needs owner approval before merge. Each change is marked "(rev 5)" in its section.

**Revision 4 (2026-12-09)** records two owner decisions from 2026-12-09 (Q17 and Q18). It also folds in the open follow-ups from the assessments of PRs #22–#24 and the keymap backlog card t_11635abb. SPEC does not change. What changed:

- **Roof edges and a ground modifier (Q17 = C, D39, D40).** A first draw-box press on a roof edge still stacks a new room, and T11's nearest-visible-face rule stays. Holding **Alt** on the first press starts the box on the ground instead, even over a roof. The modifier is a new Preferences entry, "Draw box on the ground" (`drawOnGround`, default `Alt+Left`), under the same rules as pan, orbit and zoom (§3.9). A new task, **T24**, builds it. **T13** first gives draw box and picking one ray host and one nearest-hit helper (T12 follow-up F3), because its drag needs the same ray.
- **Open asks first (Q18, D41).** With unsaved changes, Open asks "Discard the changes to the current project?" after a file is chosen and read, and before it loads. Cancel changes nothing. A new task, **T25**, builds it and flips the e2e test that expects no question.
- **Press ownership (D36).** The tool that gets a press keeps all of it: moves, up, click and cancel (n1: moves too). If tools turn off during the press because a paste preview starts, the press is cancelled, not finished (n2: this changes today's behaviour). **T13** sends moves to the owner. **T15b** adds the cancel.
- **Selection rules (D38).** Shift-click on empty space keeps the selection (P1; already true in code, T13 adds the test). With rooms and surfaces both selected (P2): nudge moves the rooms and leaves the surfaces; a drag starts only on a selected surface; the Inspector shows counts; copy, cut and delete act on the rooms only.
- **Smaller decisions.** Async commands get one rule (§3.2, D37). The saved file stays `project.solid.json` (§3.8, D42). `selection.clear` stays always enabled, so T12 follow-up F4 is declined (D43). `sameData` stays in `dirty.ts` (D44). The keymap backlog becomes a small task, **T26**, with no new CI step (D45).

**Changes to tasks.** Merged tasks do not change. **T13** gets the shared ray host and nearest-hit helper (in `picking.ts`, `drawBox.ts` and `Viewport.tsx`), sends moves to the press owner (`pointer.ts`), and gets tests for P1 and the mixed-selection rules. **T14** shows counts for a mixed selection. **T15a** applies the mixed-selection rule to copy, cut and delete, and drops deleted rooms from the selection. **T15b** cancels an owned press when a preview starts, and now also depends on T24, because both edit `Viewport.tsx`. **T18** only gets new parallel partners. **T19** depends on T24–T26 and documents the ground modifier and Open's question. New: **T24** (draw box on the ground), **T25** (Open asks first) and **T26** (keymap tidy-ups). No task needs owner approval before merge. Each change is marked "(rev 4)" in its section.

**Revision 3 (2026-12-08)** applies Spec amendment 3 (PR #9): context-dependent shortcuts (R3.9), the new shortcut-manager bullet in R3.6 and the updated A9. It also records the owner's approval of Q8–Q15 as defaulted. What changed:

- **A command's context is command metadata (D34, owner decision Q16).** `Command.keyContext` (T2, unchanged) is the only source of a command's keyboard context. `BindingTable` gains an optional command → context map, so a command outside `global` that has no default shortcut still gets its context when the user binds it, when stored overrides are loaded and when a keymap file is imported (§3.3). **T4** adds the map to the package. **T8** builds it from `registry.list()` and passes it in, and gives T16 a draft table built the same way.
- **Shortcut manager (R3.6, A9, D35).** Every binding chip shows its context. A shortcut that is also bound to a command in another context gets a "shared" marker that names the other command and its context. Searching by keys lists every command on those keys, with its context. The same keys twice in one context stay a conflict and block Save. The same keys in two contexts are allowed, shown and never flagged as a conflict (T16). T15b, the first task with a real second context, checks all of it in both browsers with the default arrow keys and with a new binding made in the manager.
- **Open plan follow-ups.** The D20 Node range and the rule B glob (only files named `commands.ts` are exempt) were already folded into revision 2. I checked both against `main` (`package.json` and `eslint.config.js`). Revision 3 adds the one detail that was missing: T1's config also exempts unit-test files (`*.test.ts`, `*.test.tsx`) from rule B (§4).

**Changes to tasks.** **T2 does not change**: `keyContext` on `Command` and `list()` reporting it are already in its text (§3.2, T2 AC 1). **T1 and T3 do not change** (T1 is merged, and T3 stays at its current scope in fix round 1). **T4** gains the context map (one more file and one more acceptance criterion). **T5** documents it in the README. **T8** passes the map in from the registry and adds `createDraft()` for T16. **T16** gets the context display, the shared marker and search by keys across contexts. **T15b** gets the real-browser A9 checks and now lists T13 as a dependency, because its acceptance criteria already use the nudge commands. This does not move the schedule, because T13 and T15a run side by side. **T19** names the A9 tests and gets one more owner check. No other task changes, and no task needs owner approval before merge. Each change is marked "(rev 3)" in its section.

**Revision 2 (2026-12-08)** applies Spec amendment 2 (PR #4): EnergyPlus-ready geometry (R5.13), site and orientation (R6.4), the EnergyPlus design note (R7.3) and the time-series load hand-off (R7.4, A13.1). What changed:

- **Surfaces, boundary conditions and partners (R5.13).** One pure function, `deriveSurfaces(model)`, turns the rooms into surfaces: rectangles with an outward normal and vertices counterclockwise as seen from outside, an outside boundary condition (`outdoors`, `ground` or `surface`), and for each room-facing surface its partner surfaces and the overlap with each. Everything is derived from the rooms and memoized per model object. Nothing derived is stored, so every edit, undo and redo gives correct links by construction (§3.13, D26–D30). The automatic surface type and the shared-wall push now use the same partner links. T6 builds it, T7 proves it stays correct through every operation, T14 shows it in the Inspector, and T11 exposes it to e2e tests.
- **Site and orientation (R6.4).** `northAngle` and `site` are part of the undoable `Model` (§3.14, D31). A new task, **T22**, adds the Project settings dialog and its undoable command. T17 adds the fields to the project file.
- **Design notes (R7.3, R7.4).** A new docs task, **T23**, writes `docs/ENERGYPLUS_INTERFACE.md` and takes `docs/FLUID_INTERFACE.md` over from T19, now with time series per room per design day (D33).
- **Domain checks.** §2 lists the EnergyPlus points I verified against the EnergyPlus 24.1 Input Output Reference, its IDD and its source code.

**Changes to tasks that have not started.** T1's scope does not change. Its text changes only to match what T1 already implements, following the T1 assessment: the `engines.node` range (D20) and the rule B glob, which exempts files named `commands.ts` only (§4). **T2 changes** in three small ways: `Model` gets `northAngle` and `site`, the empty model has `northAngle: 0` and an empty site, and `DialogId` gets `'project'` (§3.2, §3.5). **T3, T4, T20 and T5 do not change.** T6, T7, T11, T13, T14, T15a, T17, T18 and T19 change as described in their sections, where each change is marked "(rev 2)". T8, T9, T10, T12, T15b, T16 and T21 do not change.

**Revision 1 (2026-12-08)** applied the owner's answers to Q1–Q7 (Spec amendment 1, PR #3). They are recorded in §11. What changed:

- **Mouse gestures (R4.4).** Pan, orbit and zoom are bound in user preferences, not in the shortcut manager. A new task, **T20**, adds a small gesture-binding model to `packages/keymap` (D21, §3.9). T9 uses it for the camera, and T10's dialog becomes the **Preferences** dialog with a gesture editor.
- **Paste (R5.10).** D12 is replaced by one paste pipeline with pluggable placement strategies, a versioned clipboard format and a modal paste preview (§3.10). Old T15 is split into **T15a** (clipboard format, pipeline, copy/cut/delete, paste in place) and **T15b** (paste at cursor and paste adjacent, with the preview). Preview keys are ordinary reassignable commands in a keyboard **context** (D22), which T3, T4, T8 and T16 support.
- **User preferences (R6.3).** A new task, **T21**, adds a preferences store (`solid.prefs.v1`, separate from `solid.keymap.v1`) holding units, grid size, snap and the gesture bindings (§3.11, D14, D24). It also takes over the grid and units commands. T17 starts new projects from the preferences.
- **SPEC renumbering.** Amendment 1 inserted R4.4, so the old R4.4 (orbit centre) is now R4.5 and the old R4.5 (50 rooms) is R4.6. Every reference below uses the new numbers.

---

## 1. Task overview

| # | Task | Depends on | Good parallel partner | Owner approval before merge |
| --- | --- | --- | --- | --- |
| T1 | Scaffold and CI | — | — | no |
| T2 | Command API: registry, app store, undo history, modes | T1 | T3 | no |
| T3 | keymap: chords, sequences, binding table, contexts, conflicts | T1 | T2 | no |
| T4 | keymap: combo matcher with active contexts (rev 3: command → context map) | T3 | T6 | no |
| T20 | keymap: mouse gesture bindings | T4 | T6 or T7 | no |
| T5 | keymap: DOM adapter, recorder, storage, README and API docs | T20 | T7 or T21 | no |
| T6 | Model: rooms, surfaces, partners, boundary conditions, units (rev 2) | T2 | T4 or T20 | no |
| T7 | Model: edit operations, site ops, surfaces correct through every op (rev 2) | T6 | T20 or T5 | no |
| T21 | User preferences store, grid and units commands | T2, T20 | T5 | no |
| T8 | App shell and keyboard wiring (rev 3: context map from the registry) | T2, T5, T21 | T9 | no |
| T9 | Canvas: renderer, grid, camera navigation with gesture bindings | T2, T21 | T8 | no |
| T10 | Orbit cube, view commands, Preferences dialog | T8, T9 | T16 | no |
| T11 | Draw box and room rendering (rev 2: `surfaces()` hook) | T7, T10 | T16, T17 or T22 | no |
| T12 | Selection | T11 | T17 or T22 | no |
| T13 | Surface drag and nudge (rev 4: press owner gets moves, one ray host, mixed selections) | T12 | T15a, T25 or T26 | no |
| T14 | Inspector (rev 2: boundary conditions, partners, overlaps) | T13 | T15a, T15b, T24, T25 or T26 | no |
| T15a | Clipboard format, paste pipeline, copy, cut, delete, paste in place | T12, T17 | T13, T14, T24, T25 or T26 | no |
| T15b | Paste previews: paste at cursor and paste adjacent (rev 3: real-browser A9 checks; rev 4: a preview cancels a press) | T13, T15a, T16, T24 | T14, T25 or T26 | no |
| T16 | Shortcut manager (rev 3: contexts, shared shortcuts) | T8 | T10, T11 | no |
| T17 | Save, Open, New (rev 2: north angle and site in the file) | T6, T7, T8, T21 | T11 or T12 | no |
| T22 | Project settings: north angle and site (new in rev 2) | T7, T8, T17 | T11 or T12 | no |
| T18 | Responsiveness with 50 rooms | T13, T14, T15b, T17 | T25 or T26 | no |
| T23 | Design notes: ENERGYPLUS_INTERFACE.md and FLUID_INTERFACE.md (new in rev 2, docs only) | T7, T17, T22 | T14 or T18 | no |
| T24 | Draw box on the ground: the `drawOnGround` modifier (new in rev 4, Q17) | T13 | T14, T15a, T25 or T26 | no |
| T25 | Open asks before discarding unsaved changes (new in rev 4, Q18) | T17 | any remaining task except T19 | no |
| T26 | Keymap tidy-ups from card t_11635abb (new in rev 4) | T5 | any remaining task except T19 | no |
| T27 | Keep gesture overrides stored before T24 (new in rev 5, Q19) | T24 | T18 or T28 | no |
| T28 | Canvas focus and small test gaps (new in rev 5, D47) | T14, T15b | T18 or T27 | no |
| T19 | Docs, Phase 1 acceptance walk | T16, T18, T23, rev 4: T24, T25, T26, rev 5: T27, T28 | — | no |

The machine runs at most two cards at once. The "parallel partner" column lists pairs whose **Files** lists do not overlap. Any pair not listed there runs in sequence. The table is in schedule order: T20–T23 were added in revisions 1 and 2 and keep their numbers so that older references stay valid, and T15a/T15b replace the old T15.

One schedule that keeps two lanes busy:

```
lane 1: T1 ─ T2 ─ T6 ─ T7 ─ T21 ─ T9 ─ T10 ─ T11 ─ T12 ─ T13 ─ T14 ─ T18 ─ T19
lane 2:      T3 ─ T4 ─ T20 ─ T5 ─ T8 ─ T16 ─ T17 ─ T22 ─ T15a ─ T15b ─ T23 ┘
```

In revision 1, lane 2 idled for about one task after T17, because T15a waits for T12 from lane 1. T22 fills that slot, so it costs no schedule time (D32). T23 is docs only and runs beside T18. T6, T7 and T14 grow in revision 2 and sit on lane 1, the longer lane, so revision 2 lengthens the critical path by roughly one task in total. T22 and T23 add nothing to it.

Revision 3 changes no lane. T4 and T16 grow a little on lane 2, the shorter lane. T15b now also waits for T13. T13 and T15a run side by side, so T13 is normally done when T15a is. If it is not, T15b waits for it.

Rev 4: the remaining work, from `main` f1d2254:

```
lane 1: T13 ─ T14 ─ T25 ─ T18 ─ T19
lane 2: T15a ─ T24 ─ T15b ─ T26 ┘
```

T24 waits for T13 (both edit `drawBox.ts` and `Viewport.tsx`) and runs beside T14. T15b waits for T13 (`pointer.ts`) and T24 (`Viewport.tsx`). T25 and T26 are small and fill the gaps. The critical path is still T13 ─ T14 ─ T18 ─ T19, with T15b just in time for T18, so revision 4 adds no schedule time.

Rev 5: the remaining work, from `main` 5bf4672:

```
lane 1: T18 (in flight) ─────── T19
lane 2: T27 ─ T28 ──────────────┘
```

T27 and T28 share no files with T18 (§4 rule A), so they run beside it. T28 also has no file in common with T27, so the two may swap. T19 waits for all three. T27 and T28 are small, so revision 5 adds schedule time only if T18 finishes before both of them.

No task needs the owner's approval before merge. Nothing here migrates data, handles credentials, reaches the network at runtime, or deletes existing features. Revision 1 adds browser storage (`solid.prefs.v1`), but there is no released version and no stored data to migrate yet. Revision 2 adds two fields to the project file's schema version 1, which is not released either, so no migration is needed. Revision 3 changes no stored format: overrides stay keyed by command id (§3.3). Revision 5's T27 changes how `solid.prefs.v1` loads in one conflict case, but not its shape, key or version, and it writes nothing on load. It applies the owner's own decision (Q19), so it needs no separate sign-off. The owner approves this plan, and later reads the T19 acceptance walk (§9).

---

## 2. What the architect checked before planning (2026-12-08)

I ran a throwaway probe in the team's sandbox: Linux arm64 container, Node 26, Playwright 1.65.2, Three.js 0.187, Firefox 159 and Chromium 159. The probe page renders 300 Three.js boxes, reads back a pixel and logs keyboard events.

| Check | Result |
| --- | --- |
| `npx playwright install firefox chromium` | Fails with `ENOSPC`: `/tmp` is a 512 MB tmpfs that is nearly full. It works with `TMPDIR=$HOME/pwtmp`. Browsers go to `$PLAYWRIGHT_BROWSERS_PATH` (`/opt/playwright`) |
| Chromium headless shell: WebGL | WebGL2 works (ANGLE on SwiftShader). The pixel reads back correctly. 0.3–0.4 ms per frame for 300 meshes |
| Firefox **headless**: WebGL | **No WebGL context** (`FEATURE_FAILURE_WEBGL_EXHAUSTED_DRIVERS`), even with `webgl.force-enabled` and with `libegl1` installed |
| Firefox **headed under Xvfb** (`xvfb-run -a`) | WebGL2 works (`llvmpipe`). The pixel reads back correctly. 3.6 ms per frame for 300 meshes. (I had installed `libegl1 libegl-mesa0` in the sandbox before this run; it may or may not be needed.) |
| Keyboard events in both browsers | `Alt+s`, `Shift+s`, `Ctrl+Shift+Z`, `Shift+ArrowUp`, `Alt+1`, Delete, Backspace, Esc and Enter all arrive with the expected `code` (`KeyS`, `KeyZ`, `Digit1`) and modifier flags. `key` changes with Shift (`Z`), and on macOS Option changes it too (Option+S gives `ß`), so letters and digits must be read from `code` (decision D6) |
| Google Chrome in the sandbox | Not available (arm64 Linux has no Chrome build). The sandbox tests Chromium; CI tests real Google Chrome, which `ubuntu-latest` has preinstalled (§3.7) |
| Current versions | vite 8.4, react 19.3, three 0.187, typescript 7.0, vitest 5.1, eslint 10.16, typescript-eslint 8.75, @playwright/test 1.65, jsdom 31, prettier 3.10. vite needs Node ≥ 20.19 or ≥ 22.12 |
| Mouse gestures (revision 1 probe, both browsers) | Playwright drags with the middle button (plain, Shift, Ctrl, Ctrl+Alt+Shift), the right button (plain, Alt) and the left button (Shift, Ctrl, Meta) all deliver `pointerdown`, 5 of 5 `pointermove`s with the button held, and `pointerup`, with the right `button` and modifier flags. Pointer capture keeps the drag. On Linux, `contextmenu` fires on the right **press**, and `preventDefault()` on it lets the right-button drag continue. `auxclick` follows every middle and right release. So e2e tests can drive every gesture binding with real `page.mouse` and `page.keyboard.down()` input |
| Paste preview keys (revision 1 probe) | `PageUp`, `PageDown`, `Tab`, `Shift+Tab`, `Enter` and `Space` arrive with `code` equal to the key name (`Space` has `key` `" "`). `preventDefault()` on Tab keeps focus where it is |

**EnergyPlus domain checks (revision 2, 2026-12-08).** I checked the points that R5.13 and R6.4 rely on in three sources: the EnergyPlus 24.1 Input Output Reference (bigladdersoftware.com, groups "Thermal Zone Description/Geometry", "Simulation Parameters" and "Location and Climate"), the EnergyPlus v24.1.0 IDD (`idd/Energy+.idd.in`) and the v24.1.0 source (`src/EnergyPlus/SurfaceGeometry.cc`). The interzone checks in the source are long-standing: the same warnings appear in EnergyPlus 5.0 support threads.

| # | Point | What the sources say | Verified | Consequence for solid |
| --- | --- | --- | --- | --- |
| V1 | Interzone surfaces need matching partner geometry | A surface with Outside Boundary Condition `Surface` names exactly one other surface in its Outside Boundary Condition Object, and EnergyPlus links that surface back to it (`SurfaceGeometry.cc`: "Set opposing surface back to this one"). Both surfaces must exist, each naming the other (I/O Reference, `Wall:Detailed`, note on interzone heat transfer). A different vertex count between the pair is a **severe error that stops the run** ("Vertex size mismatch between base surface … and outside boundary surface"). Areas that differ by more than 2% give a **warning** ("InterZone Surface Areas do not match as expected and might not satisfy conservation of energy"). Tilts that are not opposite within 1°, and wall azimuths that are not opposite within 1°, give warnings | yes (I/O Reference and source) | A partner pair is one-to-one and must have the same shape, reversed. A wall shared with two rooms, or only partly shared, must therefore be split before export into matched pieces plus exterior pieces. R5.13 stores the overlap per partner for exactly that (§3.13). Phase 1 does not split (R5.4) |
| V2 | Vertex order | `GlobalGeometryRules`: "Surfaces are always specified as being viewed from the outside of the zone to which they belong." Vertex Entry Direction is `Counterclockwise` or `Clockwise`, and EnergyPlus uses it "to determine the outward facing normal". Starting Vertex Position is `UpperLeftCorner`, `LowerLeftCorner`, `UpperRightCorner` or `LowerRightCorner`. "For horizontal surfaces, any vertex may be chosen as the starting position, but the Vertex Entry Direction convention must be followed." The coordinate system is right-handed with X east, Y north and Z up. The I/O Reference example south wall is `(0,0,H) (0,0,0) (A,0,0) (A,0,H)` with UpperLeftCorner and Counterclockwise. Vertex input resolution is 1 mm | yes (I/O Reference and IDD) | solid's axes already match (§3.5). solid uses UpperLeftCorner + Counterclockwise (D28). The vertex table in §3.13 reproduces the I/O Reference's south-wall example exactly. Coordinates are rounded to 1e-6 m (K6), well below the 1 mm resolution |
| V3 | Outside Boundary Condition values | The IDD keys for `BuildingSurface:Detailed` are `Adiabatic`, `Surface`, `Zone`, `Outdoors`, `Foundation`, `Ground`, `GroundFCfactorMethod`, `OtherSideCoefficients`, `OtherSideConditionsModel`, `GroundSlabPreprocessorAverage`, `GroundSlabPreprocessorCore`, `GroundSlabPreprocessorPerimeter`, `GroundBasementPreprocessorAverageWall`, `GroundBasementPreprocessorAverageFloor`, `GroundBasementPreprocessorUpperWall` and `GroundBasementPreprocessorLowerWall`. `Zone` makes EnergyPlus create the partner surface itself. Surface Type keys are `Floor`, `Wall`, `Ceiling` and `Roof` | yes (IDD) | solid's three values map one-to-one: `outdoors` → `Outdoors`, `ground` → `Ground`, `surface` → `Surface` plus the partner's name. The other values (Adiabatic, Foundation/Kiva, slab and basement preprocessors) are export options for a later phase, listed in the T23 note. solid will not use `Zone`, because a partly shared surface needs a split piece anyway |
| V4 | North angle | `Building`, field North Axis: "specified in degrees from 'true north' (clockwise is positive)", default 0. "The value of 'North Axis' is ignored if a coordinate system other than 'relative' is used" (also stated as a warning in `SurfaceGeometry.cc` for the World coordinate system) | yes (I/O Reference, IDD, source) | `northAngle` has the same meaning as Building North Axis (D31). An export either writes `Relative` coordinates plus North Axis, or rotates the vertices itself when it writes `World` coordinates. T23 records this |
| V5 | Site fields | `Site:Location`: Name; Latitude in degrees, north positive, −90 to +90; Longitude in degrees, east positive, −180 to +180; Time Zone in hours from GMT, west negative, −12 to +14; Elevation in metres, −300 to below 8900. A weather file's location overrides it for weather-file runs | yes (I/O Reference and IDD) | R6.4's site fields map one-to-one to `Site:Location`. solid validates the same ranges (§3.14) |
| V6 | Spawn of EnergyPlus input | The Modelica Buildings Library's Spawn `Building` model takes an **IDF** file (`idfName`) plus `.epw` and `.mos` weather files, and is pinned to one EnergyPlus version (for example `EnergyPlus_24_2_0` in Buildings 13). Spawn removes all HVAC objects from the IDF | partly (library docs only, not run) | solid's planned epJSON will need converting to IDF, at Spawn's pinned EnergyPlus version, to feed Spawn. T23 records it as an open question. It does not affect Phase 1 |

---

## 3. Architecture

### 3.1 Components and data flow

```
             keyboard                     mouse / toolbar / Inspector / dialogs
                 │                                        │
  packages/keymap (framework-agnostic, no deps)           │  gesture.ts: modifier+button → pan/orbit/zoom
   chord ─► matcher(active contexts) ─► {run, pending, end}│  (read by src/canvas/camera, set in Preferences)
                 │                                        │
  src/keyboard/dispatcher ──────────────► registry.run(id, args?, source) ◄──── tests
                                                │  (mode guard: §3.2)
                                   src/core: Command registry
                                                │ run(ctx, args)
                                                ▼
         CommandContext: transact() │ setSelection() │ setTool() │ setMode() │ setProjectSettings() │ setPrefs() │ ui port
                                                │
                              src/core/store (AppState, immutable) ── history (undo/redo of the model)
                                                │ subscribe
                   ┌────────────────────────────┼──────────────────────────┬─────────────────────┐
                   ▼                            ▼                          ▼                     ▼
        React panels (src/ui)   canvas scene sync + paste ghost (src/canvas)   status / combo panel   src/prefs → localStorage
```

- **packages/keymap** turns key events into matches, and mouse-button events into gesture ids (§3.9). It knows command and gesture ids only as strings. It never imports from the app (A11).
- **src/core** holds the command registry, the app store and the undo history. This is the only place that can change app state.
- **src/model** is pure TypeScript with no DOM and no Three.js: room geometry, derived surfaces with boundary conditions, partners and overlaps (§3.13), site and north angle (§3.14), units, edit operations and the project file format. It has the most unit tests.
- **src/clipboard** is pure TypeScript too: the versioned clipboard format, the paste pipeline and its placement strategies (§3.10).
- **src/prefs** holds the user-preferences schema, its localStorage store and the app's gesture list and defaults (§3.11).
- **src/features/<area>/commands.ts** defines the commands for one area (edit, selection, room, surface, nudge, view, tool, file, keymap, prefs, clipboard, paste, units, grid, and project in rev 2). Vite's `import.meta.glob('../features/*/commands.ts', { eager: true })` registers them all, so no shared list file is edited by many tasks.
- **src/canvas** owns the Three.js renderer, the camera controller, the grid, the orbit cube, picking, the paste ghost and the mouse tools. It is written imperatively, without react-three-fiber (D4).
- **src/ui** holds the React panels: toolbar, status bar, combo panel, paste preview panel, Inspector, Preferences dialog and shortcut manager.

### 3.2 Command API (R2)

```ts
// src/core/command.ts
export interface Command<A = unknown> {
  id: string;              // 'area.verb', e.g. 'edit.undo', 'selection.selectRoom'
  name: string;            // 'Undo'
  description: string;     // one sentence, shown in the shortcut manager
  category: string;        // 'Edit', 'Selection', 'View', ... (grouping in toolbar and manager)
  parseArgs?(raw: unknown): A;          // validates optional arguments; throws on bad input
  isEnabled(ctx: CommandContext, args?: A): boolean;
  run(ctx: CommandContext, args?: A): void | Promise<void>;
  defaultKeys?: string[];  // keymap string form, e.g. ['Ctrl+Z'], ['s r']  (§3.3)
  keyContext?: string;     // keyboard context of its bindings; default 'global' (D22), e.g. 'pastePreview'
  modes?: ModeKind[];      // modes in which it may run; default ['idle'] (mode guard below)
  toolbar?: { group: string; order: number; icon?: string };
}

export interface CommandContext {
  readonly state: AppState;
  transact(label: string, update: (m: Model) => Model,
           opts?: { selectionAfter?: SelectionItem[] }): void;  // one undo step
  setSelection(items: SelectionItem[]): void;   // not an undo step
  setTool(tool: ToolId): void;
  setMode(mode: Mode): void;                    // enter or leave a modal mode, not an undo step
  setProjectSettings(patch: Partial<ProjectSettings>): void;  // units/grid/snap: writes the project AND
                                                              // the same keys in prefs (D24), not an undo step
  setPrefs(patch: Partial<UserPrefs>): void;    // prefs only (gesture bindings), not an undo step
  setClipboard(payload: ClipboardPayload): void; // copy/cut only, not an undo step (§3.10)
  ui: UiPort;   // focusField, openDialog, closeDialog, pickFile, download, notify,
                // pointerGroundPoint, camera (view commands)
}

// src/core/registry.ts
registry.register(cmd); registry.list(); registry.get(id);
registry.isEnabled(id, args?);
registry.run(id, args?, source: 'keyboard' | 'toolbar' | 'mouse' | 'inspector' | 'dialog' | 'test')
  → { ran: boolean; reason?: 'unknown' | 'disabled' | 'mode' | 'bad-args' };
registry.onRun(listener)   // { id, args, source, ran } for the status bar and tests
```

**State** (`src/core/state.ts`):

```ts
interface AppState {
  project: ProjectState;           // saved in the project file
  selection: SelectionItem[];
  tool: ToolId;                    // 'select' | 'drawBox'
  mode: Mode;                      // 'idle', or a modal preview (§3.10)
  clipboard: ClipboardPayload | null;   // internal clipboard (D13, §3.10)
  prefs: UserPrefs;                // per browser, localStorage solid.prefs.v1 (§3.11)
  dialog: DialogId | null;         // 'prefs' | 'shortcuts' | 'project' (rev 2: Project settings, T22) | null
}
interface ProjectState { model: Model; settings: ProjectSettings }   // only `model` is under undo
                                                                       // (rev 2: north angle and site are in `model`, §3.14)
interface ProjectSettings { units: 'IP' | 'SI'; gridSize: number; snap: boolean }
interface UserPrefs extends ProjectSettings {
  gestures: Record<string /* 'pan' | 'orbit' | 'zoom' | rev 4: 'drawOnGround' */, string[]>;  // overrides only, gesture string form (§3.9)
}
type Mode = { kind: 'idle' } | { kind: 'pastePreview'; session: PasteSession };   // PasteSession: §3.10
type ModeKind = Mode['kind'];
type SelectionItem = { kind: 'room'; roomId: string } | { kind: 'surface'; roomId: string; face: FaceKey };
```

T2 writes all of these types. `PasteSession` and `ClipboardPayload` are declared, types only, in `src/clipboard/types.ts` by T2, so that `src/core` compiles before T15a exists. `store.ts` takes its initial state from `main.tsx` (`initStore(initial)`), so T21 can start the app from the stored preferences.

**Rules:**

- Every user action is a registered command. Toolbar buttons, menus, mouse tools, Inspector edits, dialog buttons, shortcuts and tests all call `registry.run`. Only a command's `run` receives a `CommandContext`, so only commands can change state. A lint rule enforces this (rule B, §4).
- **No-argument rule.** Every command can run with no arguments, because a shortcut has none. Without arguments a command acts on the current context (the selection, or the cursor on the grid), or it opens or focuses the UI that asks for the input. For example: `room.drawBox` starts the draw tool, `room.setHeight` focuses the Inspector's height field, `surface.push` pushes the selected surfaces out by one grid step, and `file.open` opens the file picker. With arguments (from a mouse tool, the Inspector or a test) it acts on them directly. So every command can be bound (R3.1).
- **Undo** (R2.3, R5.11): the model is immutable plain data. `transact` stores the `Model` before and after, plus the selection before and after. History holds at most 500 steps. A change that leaves the model identical adds no step. Undo restores the model and the selection. New and Open clear the history (R6.2). Units, grid size and snap are settings, not model changes, so they are not undo steps (D24).
- **One user action, one step:** a mouse drag shows a live preview that is not in the store (§3.6). Releasing the mouse runs one command, `surface.push { roomId, face, distance }` (rev 5 fixes the argument shape, §3.6). Each nudge is one command. Holding an arrow key repeats the command, and each repeat is one step. A paste is one step when it is placed, and a cancelled preview adds none (§3.10).
- **Not commands:** continuous camera gestures (pan, orbit, zoom by drag or wheel), hover highlight, the drag preview, the paste ghost following the cursor, the pending combo and typing inside a form field are transient feedback, not actions. Discrete view actions (orbit cube clicks, views, frame selection) are commands. Gesture bindings are edited in user preferences, not in the shortcut manager (SPEC R4.4, owner decision Q3).
- **Modes and the mode guard** (D23): `state.mode` is `idle` or a modal preview (only `pastePreview` in Phase 1). A command runs only in the modes listed in its `modes` (default `['idle']`). Otherwise `run` returns `ran: false, reason: 'mode'`, and the status bar says "Finish or cancel the paste first". View commands list every mode, so the user can still turn the view during a preview. Rev 5 (D49): so do the dialog-completion commands `keymap.apply` and `dialog.close`, which change no model. `keymap.openManager` stays idle-only. The dispatcher also turns the mode into the keyboard's active context (D22), so a preview's keys win over global ones.
- **Disabled commands:** a matched shortcut is always consumed (`preventDefault`). If the command is disabled, nothing runs and the status bar says "<name> is not available now".
- **Async commands (rev 4, D37).** `run` may return a promise, for example `file.open` while it waits for the file chooser. The `registry.run` result and the `onRun` event cover only the part of `run` before its first `await`. Code after an `await` does not change state through the old `ctx`. It calls `registry.run` again, so that change gets its own run event, mode check and undo step. `file.open` already works this way: once the file is read, it runs `file.open { text }` with source `dialog` (T17). T2's registry needs no change.

### 3.3 Keymap package (R3, A11)

Package `@solid/keymap` in `packages/keymap/`. Plain TypeScript, ESM, no runtime dependencies, its own `tsconfig.json`, Vitest tests and README. It is not published to npm in Phase 1 (owner decision Q7), but it stays publish-ready: no dependencies, a clean `exports` map, and the standalone check in CI (§3.7). Another project uses it with `npm pack` or a git dependency. Besides keyboard shortcuts it holds the small mouse gesture-binding module (§3.9, D21).

```ts
// Data
type NamedKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Escape' | 'Enter'
  | 'Backspace' | 'Delete' | 'Tab' | 'Space' | 'Home' | 'End' | 'PageUp' | 'PageDown'
  | 'Insert' | `F${1|2|3|4|5|6|7|8|9|10|11|12}`;
interface Chord { key: string /* 'a'–'z', '0'–'9' or a NamedKey */; ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }
type Sequence = Chord[];
interface Binding { command: string; keys: Sequence; context?: string /* default 'global' */ }
type Kind = 'modifier' | 'combo' | 'single';

// chord.ts / sequence.ts (T3)
chordFromEvent(e: KeyboardEventLike): Chord | null;  // null for bare modifier presses and unsupported keys
classify(seq): { kind: Kind } | { error: string };
parseSequence('Ctrl+Shift+Z' | 's r' | 'Shift+ArrowUp'): Sequence;   // throws on invalid
formatSequence(seq): string;                                          // inverse of parse
sequenceEquals(a, b): boolean;

// keymap.ts (T3; the third constructor argument is rev 3, added by T4)
class BindingTable {
  constructor(defaults: Binding[], overrides?: Overrides, opts?: BindingTableOptions);
  //   a command's context: opts.contexts[id] if given, else the context of its defaults, else 'global' (D34)
  all(): Binding[]; forCommand(id): Sequence[]; commandsFor(seq, context?): string[];
  set(commandId, seqs: Sequence[]): void;      // replaces that command's bindings, keeps its context
  reset(commandId?): void;                     // one command, or all
  overrides(): Overrides;                      // only what differs from the defaults
}
interface BindingTableOptions {               // rev 3 (T4, D34)
  contexts?: Readonly<Record<string /* command id */, string /* context */>>;   // read with Object.entries
}
type Overrides = Record<string /* command id */, string[] /* formatted sequences; [] = unbound */>;
findConflicts(bindings: Binding[]): Conflict[];       // { keys, context, commands[] }: same keys, same context, different commands
browserReserved(seq): boolean;                         // Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab, ...

// matcher.ts (T4)
createMatcher(getBindings: () => Binding[], opts?: { contexts?: () => string[] }): Matcher;
//   contexts(): the active contexts, most specific first; default () => ['global'] (D22)
matcher.feed(chord): MatchResult;  matcher.pending(): Pending | null;  matcher.cancel(): void;
type MatchResult =
  | { type: 'run'; command: string; keys: Sequence }
  | { type: 'pending'; keys: Sequence; candidates: Binding[]; complete: Binding | null }
  | { type: 'end'; reason: 'no-match' | 'cancelled' | 'enter-no-match' | 'emptied' }
  | { type: 'none' };   // not a shortcut and no combo pending: let the browser have it

// dom.ts, recorder.ts, storage.ts (T5)
attachKeymap(target: EventTarget, matcher, handlers: { onRun, onPending, onEnd },
             opts?: { isEditable?(t: EventTarget | null): boolean; enabled?(): boolean }): () => void;
createRecorder(): { feed(chord): RecorderState; keys(): Sequence; reset(): void };
serializeOverrides(o): string;  parseOverrides(json): Overrides;   // {"format":"keymap","version":1,"overrides":{...}}
createLocalStorageStore(key: string): { load(): Overrides | null; save(o): void; clear(): void };

// gesture.ts (T20): see §3.9
```

**Shortcut kinds** (R3.2, R3.3):

- **modifier**: one chord with at least one of Ctrl, Alt, Shift or Meta plus a letter or digit. Example: `Ctrl+Z`. Meta (Cmd on a Mac) can be bound by the user, but no default uses it (owner decision Q1).
- **combo**: one or more chords, each an unmodified letter or digit. Example: `s r`, `b`.
- **single**: one chord of a named key, with or without modifiers. Examples: `Delete`, `ArrowUp`, `Shift+ArrowUp`, `F2`, `PageUp`.
- Anything else is invalid, for example punctuation keys or a combo with a modifier in it. Punctuation depends on the keyboard layout, so Phase 1 leaves it out.

**Contexts** (D22, R3.9): every binding belongs to one context, `'global'` unless its command says otherwise (`keyContext`). The matcher only considers bindings whose context is active. When two active contexts bind the same keys, the more specific context (earlier in the list) wins. The app layers contexts: while a paste preview shows, the active list is `['pastePreview', 'global']`, so preview keys win, global keys still match, and the registry's mode guard (D23) decides whether a global command may run. (A user of the package can also make one context active alone to block everything else.) Conflicts are checked per context, so `ArrowLeft` can be `nudge.left` globally and `paste.side.left` in the paste preview.

**Where a command's context comes from** (rev 3, D34, owner decision Q16). The context is part of the command's definition (`Command.keyContext`, §3.2), not of its bindings, so it is known even when the command has no default shortcut (R3.9). `BindingTable` takes it through `opts.contexts`, a map from command id to context:

- A command's context is `opts.contexts[id]` when the map has it. Otherwise it is the context of the command's default bindings, as in T3. Otherwise it is `'global'`.
- The constructor throws, naming the command and both contexts, when a default binding's `context` (with `undefined` read as `'global'`) differs from the map's entry for that command. The constructor also throws on a context that is not a non-empty string. Both are programming errors, so the app finds them at startup.
- The context never changes after construction: `set`, `reset` and stored overrides all keep it. So a `pastePreview` command with no defaults that the user binds to `ArrowLeft` is bound in `pastePreview`, both now and after a reload or an import.
- Without `opts`, the table behaves exactly as in T3.
- The app builds the map from `registry.list()`, with one entry per registered command (`keyContext ?? 'global'`). It builds the default bindings from the same commands with the same contexts, so the two cannot disagree (T8, `src/keyboard/bindings.ts`).

**Shared shortcuts** (rev 3, R3.6, R3.9, A9, D35): one shortcut may be bound to several commands in different contexts. This is allowed, it is not a conflict, and the shortcut manager shows it (T16). In the defaults, `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` and `Escape` are each bound once in `global` and once in `pastePreview` (§3.4). Only the same keys on two different commands in the **same** context are a conflict (`findConflicts`, unchanged).

**Matcher rules** (R3.3; T4's tests cover each line). "Bound" means bound in an active context (D22); bindings in inactive contexts are invisible to every rule below.

1. No combo pending:
   - a modifier or single chord that is bound → `run`;
   - an unmodified letter or digit → starts combo mode, then rule 2 applies to that first key;
   - anything else → `none`.
2. After each combo key:
   - the keys so far equal exactly one binding and no longer binding starts with them → `run`;
   - the keys are the start of longer bindings → `pending` (with `complete` set if the keys are also a whole binding);
   - the keys match nothing → `end: no-match`, and nothing runs.
   Matching is on whole bindings only: typing `s` never runs `s r` early (D7).
3. While pending:
   - **Enter** runs `complete` if there is one, otherwise `end: enter-no-match`;
   - **Esc** → `end: cancelled`, and the Esc binding does **not** also run;
   - **Backspace** removes the last key, and `end: emptied` if none are left;
   - any other key that cannot extend a combo (a named key, or any chord with a modifier) → `end: no-match`, and nothing runs;
   - bare modifier presses and auto-repeat (`event.repeat`) are ignored.
4. No timeout.
5. Arrow keys, Esc, Delete, Backspace, Enter, Tab, Space and F-keys never start a combo.

**DOM adapter** (R3.5): listens to `keydown` on the target and skips IME composition events. When focus is in an editable element (`input` other than buttons/checkboxes, `textarea`, `select`, `[contenteditable]`, `role="textbox"`), only Esc is handled: it blurs the field and nothing else runs. `enabled()` returns false while a modal dialog is open. Matched keys get `preventDefault()`.

**Recorder** (shortcut capture in the manager): a first chord with a modifier, or a named key, completes at once. Letters and digits accumulate as a combo until Enter. Esc cancels and Backspace removes the last key.

**Persistence** (R3.7): the app stores only the overrides, under localStorage key `solid.keymap.v1`. A command listed in the overrides uses exactly those sequences, and `[]` means unbound. Every other command keeps its defaults, so commands added later still get their defaults. Overrides are keyed by command id, and a command's context is fixed by the command (D34), so contexts need no change to this format. Export and import use the same JSON. Import loads into the manager's draft, and nothing is saved until the user clicks Save. This store holds keyboard bindings only. User preferences, including mouse gestures, have their own store (§3.11, owner decision Q5).

### 3.4 Default bindings

Defaults live next to each command (`defaultKeys`). A unit test (T8) asserts that the full default set has no conflicts (per context) and that the spec-mandated rows are present.

| Command | Default | Source |
| --- | --- | --- |
| `edit.undo` | `Ctrl+Z` | R3.8 |
| `edit.redo` | `Ctrl+Y`, `Ctrl+Shift+Z` | R3.8 |
| `edit.copy` / `edit.cut` | `Ctrl+C` / `Ctrl+X` | R3.8 |
| `edit.paste` (paste in place) | `Ctrl+V` | R3.8, R5.10 |
| `edit.pasteAtCursor` | `Ctrl+Shift+V` | R5.10 |
| `edit.pasteAdjacent` | `p a` | R5.10 gives no default. A combo avoids `Ctrl+Alt+V`, which is AltGr+V on some Windows layouts |
| `edit.delete` | `Delete`, `Backspace` | R3.8; Backspace because the Mac "delete" key sends Backspace |
| `nudge.up` / `.down` / `.left` / `.right` | arrow keys | R3.8; Up/Right push out, Down/Left pull in (D11, owner decision Q2) |
| `nudge.upLarge` / `.downLarge` / `.leftLarge` / `.rightLarge` | `Shift+` arrow keys | R3.8 |
| `selection.selectRoom` | `s r` | R3.8 |
| `selection.clear` | `Escape` | R3.8 |
| `selection.selectAll` | `Ctrl+A` | convention |
| `room.drawBox` | `b` | |
| `view.orbitToSelection` | `f` (frame) | |
| `view.top` / `.bottom` / `.front` / `.back` / `.left` / `.right` / `.home` | `v t` / `v u` / `v f` / `v k` / `v l` / `v r` / `v h` | |
| `grid.toggleSnap` | `g s` | |
| `units.toggle` | `u t` | |
| `file.new` / `file.open` / `file.save` | `Alt+N` / `Ctrl+O` / `Ctrl+S` | Ctrl+N cannot be overridden in Chrome |
| `keymap.openManager` | `k m` | |
| `prefs.open` | `o p` | |
| `project.openSettings` | `p s` | rev 2 (R6.4, T22). Shares the `p` prefix with `p a`; neither is complete after `p`, so both wait for the second key |

**Paste preview context** (`keyContext: 'pastePreview'`, active only while a paste preview shows; D22, §3.10). These are ordinary commands, listed and rebindable in the shortcut manager under "Paste preview":

| Command | Default | Source |
| --- | --- | --- |
| `paste.side.left` / `.right` | `ArrowLeft` / `ArrowRight` | R5.10 (west / east) |
| `paste.side.back` / `.front` | `ArrowUp` / `ArrowDown` | R5.10 (north / south, like a room nudge, D25) |
| `paste.side.above` / `.below` | `PageUp` / `PageDown` | R5.10 |
| `paste.side.next` / `.prev` | `Tab` / `Shift+Tab` | R5.10 "cycling with a key" |
| `paste.confirm` | `Enter` | R5.10 |
| `paste.cancel` | `Escape` | R5.10 |

The arrow keys and `Escape` are bound in both contexts. That is R3.9's own example: the arrows nudge normally and choose the side during paste adjacent. The manager shows each pair as shared, not as a conflict (§3.3, D35).

Meta (Cmd) does not mirror Ctrl in any default (owner decision Q1). All other commands start unbound, and every one of them can be bound in the manager. Pan, orbit and zoom are not commands and are not in this table. Their mouse bindings are in §3.9.

### 3.5 Model and geometry (R5, R6.1)

```ts
// src/model/types.ts (created by T2, logic added by T6 and T7)
type FaceKey = 'bottom' | 'top' | 'north' | 'south' | 'east' | 'west';
type SurfaceType = 'floor' | 'externalWall' | 'internalWall' | 'ceiling' | 'roof';
interface Room {
  id: string;            // crypto.randomUUID()
  name: string;          // 'Room 1', ...
  x: number; y: number;  // south-west corner of the footprint, metres
  width: number;         // along +x (east), metres
  depth: number;         // along +y (north), metres
  base: number;          // base elevation (floor), metres
  height: number;        // floor to ceiling, metres
  typeOverrides: Partial<Record<FaceKey, SurfaceType>>;
}
interface Vec3 { x: number; y: number; z: number }   // metres (also used by §3.10)
// rev 2 (R6.4, §3.14): north angle and site are part of the undoable model
interface Site {              // optional placeholders in Phase 1; null = not set
  name: string | null;
  latitude: number | null;    // degrees, north positive, −90..90
  longitude: number | null;   // degrees, east positive, −180..180
  timeZone: number | null;    // hours from GMT, west negative, −12..14
  elevation: number | null;   // metres above sea level, −300..<8900
}
interface Model {
  rooms: readonly Room[];
  northAngle: number;         // degrees in [0, 360): EnergyPlus Building North Axis (D31)
  site: Site;
}
// The empty model (T2, src/core/state.ts): { rooms: [], northAngle: 0, site: all fields null }
```

- **Axes:** Z-up throughout. x is east, y is north, z is up. Three.js is set to Z-up (`camera.up = (0, 0, 1)`), so there is no axis swap between the model and the renderer. Face normals: east +x, west −x, north +y, south −y, top +z, bottom −z. These are the EnergyPlus axes (V2). "North" in this plan (nudges, paste sides, wall names) is **plan north**, the model's +y. True north is `northAngle` degrees counterclockwise from +y in plan, because North Axis is measured clockwise from true north to the building's +y (V4). Phase 1 uses `northAngle` for nothing else (R6.4).
- **Tolerance:** `EPS = 0.0005` m (0.5 mm) for coplanarity and overlap. Stored values are rounded to 1e-6 m after every operation, to stop float drift from the 0.3048 m grid.
- **Surfaces, partners and typing** (rev 2): `deriveSurfaces(model)` in `src/model/surfaces.ts` (T6) computes every surface, its polygon, normal, outside boundary condition, partners and overlaps, and its type, all from the rooms. §3.13 specifies it. It replaces revision 1's separate `typeSurfaces`. The typing rules of R5.2–R5.4 become:
  - `bottom` is always a floor;
  - a wall is internal if it has at least one partner (§3.13: an opposite-facing wall of another room in the same plane, overlapping by more than EPS in both directions). Otherwise it is external;
  - `top` is a ceiling if it has at least one partner (another room's `bottom` in the same plane, footprints overlapping by more than EPS in both directions). Otherwise it is a roof;
  - touching only along an edge or at a corner does not count;
  - the effective type is the override if there is one, otherwise the automatic type. Each surface lists `{ auto, effective, overridden }`;
  - it is O(n²) over rooms, well under 1 ms for 50 rooms, and memoized on the model object.
- **Push** (`pushFace(model, roomId, face, distance, gridSize)`, R5.6–R5.9):
  1. Find the **partner set**: the transitive closure of the pushed surface's partner links (rev 2: `deriveSurfaces(model)`, §3.13). Partner links are geometric and ignore type overrides (D29). All of them move by the same world-space distance, so rooms that shared the plane keep sharing it (R5.8).
  2. Moving a top or bottom face changes the height or the base and height. Moving a wall changes x/width or y/depth.
  3. **Clamp:** no affected room may get a width, depth or height below `gridSize`. If one would, the distance is cut back until the smallest dimension equals `gridSize` exactly, for all moved faces together (R5.9).
  4. A drag snaps the face's **absolute** coordinate to the grid when snapping is on. A nudge moves by ±1 or ±10 grid steps (a delta).
- **Room move** (`moveRooms`, nudge with whole rooms selected): moves x and y only. Neighbours do not move with it, and surface types update.
- **Duplicate** (`duplicateRooms(rooms, offset: {x, y, z})`): new ids, names `"<name> copy"`, overrides kept. `z` shifts the base elevation. The paste pipeline uses it for every paste mode (§3.10).
- **Overlapping volumes** are allowed and not validated in Phase 1 (risk K7). Paste in place creates exactly this case on purpose.
- **Units** (`src/model/units.ts`): SI is stored internally (R6.1).
  - IP display is feet and inches to the nearest 1/16" (`10' 6 1/2"`). SI display is metres with up to 3 decimals (`3.05 m`).
  - Input accepts `10'`, `10' 6"`, `10'6`, `126"`, `10.5` (in the current unit), `3.05 m`, `305 cm` and `3050 mm`.
  - Rev 2: `formatArea` shows areas in ft² (IP) or m² (SI) with 2 decimals, for the Inspector's surface and overlap areas. Angles and latitude/longitude are plain decimal degrees in both unit systems; site elevation is a length and follows the units.
  - Built-in defaults (used when there are no stored preferences, §3.11): units IP, grid 1 ft (0.3048 m), snap on. New room height 10 ft (3.048 m). SPEC's "10 ft / 3.05 m" is the same height rounded. In SI, the new-room height field defaults to 3.05 m.

### 3.6 Canvas (R4)

- `src/canvas/renderer.ts` owns one `WebGLRenderer`, renders **on demand** (only when something changed), and resizes with the container.
- `sceneSync.ts` diffs the model by room object identity. Each room is 6 face meshes (one per face, for picking and per-face colour) plus edge lines. Colours come from the effective surface type, and overridden faces get a marker. Selected faces and rooms are highlighted.
- `camera.ts`: our own controller (D5).
  - **Pan** moves camera and target in the view plane.
  - **Orbit** rotates the camera and target about the **pivot**. The pivot is fixed when the orbit starts: the bounding-box centre of the selection, or of the model if nothing is selected, or the grid origin when the model is empty (R4.5).
  - **Zoom** by drag moves the camera toward or away from the point under the press, by the vertical drag distance. The **wheel** always zooms toward the point under the cursor (R4.3). The wheel is not a gesture binding in Phase 1.
  - **Gesture bindings** (R4.4) come from `gestureTable(state.prefs)` in `src/prefs/gestures.ts` (§3.9, §3.11). On `pointerdown` the viewport turns the event into a gesture chord (`gestureChordFromEvent`) and asks the table for a gesture. If there is one, the camera takes the drag with pointer capture. Otherwise the event goes to the paste preview (if one shows) or to the active tool. Rev 4: the viewport asks only for camera gestures (`cameraGestureFor`, T24). The `drawOnGround` entry is read by draw box, not by the camera (§3.9).
  - **Click versus drag:** a gesture bound to the left button with modifiers (for example Shift+Left) only starts after the pointer moves more than 4 px. A press and release without that movement goes to the tool as a click, so Shift-click still toggles the selection (R5.5).
  - The viewport calls `preventDefault()` on `contextmenu` (Phase 1 has no context menu, and right-button drags need it, §2) and on middle-button `mousedown` (Firefox autoscroll on Windows).
  - **Focus (rev 5, D47, T28).** Because the press's default action is cancelled, the browser does not move the focus. So on every `pointerdown` on the canvas, before the orbit cube, a gesture or a tool gets the press, the viewport blurs `document.activeElement` when it is an element outside the viewport container. The height prompt lives inside the viewport and keeps its focus. A blur commits an Inspector field as before (T14), so a press there still gives one undo step.
- `grid.ts`: a ground grid at z = 0 with a line every grid step and a heavier line every 10 steps, faded with distance. `snapPoint()` and `snapValue()` respect `snap`.
- `orbitCube.ts`: a small second scene drawn in a corner viewport (scissor), with a labelled cube (Top, Bottom, Front, Back, Left, Right) that turns with the main camera.
  - Raycasting it picks one of 26 regions (6 faces, 12 edges, 8 corners), and the click runs `view.setOrientation { direction }`.
  - Front looks from −y toward +y.
  - View changes animate for 200 ms, or not at all under `prefers-reduced-motion`.
- **Tools** (`src/canvas/tools/`): `select` (click, Shift-click, drag a selected surface) and `drawBox`. A tool gets pointer events from the viewport and calls `registry.run`. During a gesture, Esc cancels it and is consumed by the tool, like releasing the mouse. While a paste preview shows, tools get no pointer events (§3.10).
- **Press ownership (rev 4, D36; T11 D2).** The tool that gets a `pointerdown` owns that press until it ends. The press's moves, up, click and cancel go to the owner, even if the active tool changes meanwhile (for example `b` during a drag) (n1). Moves with no button down go to the active tool. If tools turn off during an owned press, because a paste preview starts and `mode` leaves `idle`, the router calls the owner's `cancel()` at once (n2). The rest of that press goes nowhere: not to a tool and not to the paste preview. Starting a preview also calls the active tool's `cancel()`, so draw box drops a footprint waiting for its second click. A camera gesture is not a tool press and keeps running. T13 sends moves to the owner, and T15b adds the cancel.
- **Paste ghost** (`src/canvas/ghost.ts`, T15b): translucent, unpickable meshes of the clipboard rooms at the preview's current placement. Like the drag preview, it is drawn without touching the store.
- **Drag** (R5.6): the drag only starts on a surface that is **already selected**, after the pointer moves more than 4 px. The pointer ray is projected onto the face's normal line (closest point between two lines). The preview is a model computed with `pushFace` and rendered without touching the store. On release, `surface.push { roomId, face, distance }` runs once (rev 5: the arguments match the selection items, as T13 built it; earlier text said `{ surface, distance }`). Rev 4 (D38): the surface itself must be in the selection. A face of a selected room does not count, and a press there is a plain click. Only the pressed surface moves, even when several surfaces are selected.
- **Draw box** (R5.1):
  - press and drag, or click twice, for the footprint corners, snapped;
  - a height field appears near the cursor with the default height; Enter or a click confirms, and Esc cancels;
  - the confirm runs `room.drawBox { x, y, width, depth, base, height }`;
  - if the first corner is on a room's top face, the work plane is that face's elevation, so drawing on a roof stacks a room (A2). The base elevation can also be edited in the Inspector;
  - rev 4 (Q17, D39, D40): a top face counts only when it is the nearest visible face under the cursor (T11's rule). Roof edges are inclusive, so a press on a roof edge stacks. Holding the `drawOnGround` modifier (default Alt) on the first press puts the work plane at z = 0, even over a roof. Draw box and picking use one ray host and one nearest-hit helper;
  - afterwards the tool returns to `select`.
- **Test hook:** `window.__solid` is always installed (it is small and useful for debugging):
  - `run(id, args)`, `state()` (a snapshot), `commands()` and `log()` (the `onRun` events with their source);
  - `screenPoint(roomId, face)` (the projected face centre, so e2e tests can click surfaces);
  - rev 2: `surfaces()` (T11): `{ surfaces, violations }`, the plain-JSON result of `deriveSurfaces` for the current model plus `checkSurfaceInvariants` (§3.13). e2e tests read boundary conditions, partners and overlaps here, and assert that `violations` is empty;
  - `camera()` ({position, target, pivot, animating}), `ghost()` (the paste preview's current placement, or null; T15b) and `perf()` (T18).
  
  e2e tests drive the app with **real keyboard and mouse input** and use the hook only to set up fixtures and read state.

### 3.7 Testing and CI (R1.3, A12, A14)

- **Unit tests:** Vitest with two projects. `keymap` runs `packages/keymap/test/**/*.test.ts` in the `node` environment. The DOM adapter tests use jsdom through a per-file `// @vitest-environment jsdom` comment. `app` runs `src/**/*.test.{ts,tsx}` in `jsdom`.
- **e2e:** Playwright in `e2e/*.spec.ts`, always against the production build (`vite build` + `vite preview --port 4173 --strictPort`), never the dev server, so tests see what users get. Projects:
  - `firefox`: **headed**, run under `xvfb-run -a` on Linux. Headless Firefox has no WebGL in our sandbox (§2).
  - `chromium`: Playwright's bundled Chromium, headless. Used in the sandbox.
  - `chrome`: `channel: 'chrome'`, real Google Chrome, headless. Used in CI, where `ubuntu-latest` already has it, so nothing is downloaded.
  - `workers: 2`, `retries: 0`, `forbidOnly` in CI, reporters `list` plus `html` (never opens).
  - No screenshot-comparison tests: the Chromium headless shell in the arm64 sandbox crashes on screenshot-heavy runs. Read state through `window.__solid`. For rendering, read single pixels (`readPixels`) when needed.
  - **Poll canvas reads; never read once (rev 5, D48).** Under software WebGL (Firefox on xvfb), a frame or a cursor read can lag behind the input. Any e2e check that reads a pixel, the cursor's ground point (`viewport().cursor`) or the canvas cursor style does it in `expect.poll` with a timeout of up to 10 s. A wrong value still fails when the poll times out. When the read depends on the pointer and comes back null, the poll moves the mouse to the same point again before the next read, because the cursor tracker can be cleared between reads. The poll returns the value it accepted, not a fresh read. PR #35 (merged at 5bf4672) set this pattern in `e2e/smoke.spec.ts` (pixel), `e2e/draw.spec.ts` and `e2e/draw-ground.spec.ts` (`groundAt`), `e2e/file.spec.ts`, `e2e/file.tester.spec.ts` and `e2e/preferences.spec.ts` (`cursorAt`). Copy it from there. This was an owner-approved, test-only fix outside the plan, with no app change.
- **Scripts** (root `package.json`):
  - `dev`, `build` (keymap, then app), `preview`, `typecheck` (`tsc -b`), `lint` (ESLint + `prettier --check`), `test` (Vitest, both projects);
  - `test:keymap` (`npm test -w @solid/keymap`), `check:keymap` (A11 standalone check, below);
  - `e2e:firefox` (wraps itself in `xvfb-run -a` on Linux when `DISPLAY` is unset), `e2e:chromium`, `e2e:chrome`.
- **A11 standalone check** (`scripts/check-keymap-standalone.mjs`):
  1. `npm pack -w @solid/keymap` into a temp dir;
  2. `npm init -y` and `npm install <tarball>` in a fresh temp dir outside the repo;
  3. import it in Node and call `parseSequence('Ctrl+Z')` (T20 adds `parseGestureChord('Shift+Middle')`);
  4. assert that the package's `dependencies` field is empty or missing.
  
  ESLint also forbids imports in `packages/keymap/**` that leave the package (rule C).

**CI workflow (`.github/workflows/ci.yml`), owned by T1:**

- `on: pull_request` (branches `[main]`) only. There is no `push`, no `schedule` and no `workflow_dispatch`, because SPEC R1.3 and §6 say pull requests only. A run can be repeated with "Re-run jobs" on the PR.
- `paths-ignore: ['**/*.md', 'docs/**']`.
- `concurrency: { group: "ci-${{ github.event.pull_request.number || github.ref }}", cancel-in-progress: true }`.
- `permissions: contents: read`.
- **Exactly one job, `ci`, on `ubuntu-latest`, `timeout-minutes: 15`** (raised from 10 on 2026-12-15, owner decision Q26)**.** There is no matrix and no macOS or Windows runner. Firefox and Chrome behave the same across operating systems for what we test. The OS-specific parts (Option-key characters on macOS, the Mac delete key) are pure key-normalization logic, covered by unit tests with synthetic events. The owner's Mac covers them by hand in the acceptance walk.
- Steps:
  1. checkout
  2. `actions/setup-node` (Node 24, `cache: npm`)
  3. `npm ci`
  4. `npm run typecheck`
  5. `npm run lint`
  6. `npm test`
  7. `npm run build`
  8. `npm run check:keymap`
  9. cache `~/.cache/ms-playwright`, keyed on the OS and the Playwright version
  10. `npx playwright install --with-deps firefox` on a cache miss, or `npx playwright install-deps firefox` on a hit. If `xvfb-run` is missing on the runner, this step also runs `sudo apt-get install -y xvfb`
  11. `npm run e2e:firefox`
  12. `npm run e2e:chrome`, with `if: ${{ !cancelled() }}` so both browsers report
  13. upload `playwright-report/` on failure only, `retention-days: 7`
- Target: the job finishes in under 6 minutes through T19. If e2e time grows past that, the task that grows it trims or parallelizes specs. It does not raise the timeout.

**Tester recipe for real-browser checks (sandbox):**

```sh
# in a fresh scratch copy of the PR head under $HOME (never /tmp)
npm ci
mkdir -p ~/pwtmp && TMPDIR=~/pwtmp npx playwright install firefox chromium   # /tmp is too small
npm run typecheck && npm run lint && npm test && npm run build && npm run check:keymap
npm run e2e:firefox      # headed Firefox under xvfb-run (WebGL via llvmpipe)
npm run e2e:chromium     # bundled Chromium headless (WebGL via SwiftShader)
```

- If Firefox reports no WebGL under Xvfb, install `libegl1 libegl-mesa0` with `apt-get` **inside the sandbox** (never on the owner's Mac) and note it in the report.
- Kill any `vite preview` still listening on 4173 before a run.
- Google Chrome results come from the CI `chrome` step. The sandbox has no Chrome.
- Every TEST_REPORT.md lists the browser versions, the commands, the pass/skip counts per browser, and the CI run link at the PR's exact head.

### 3.8 Project file (R6.2)

```json
{
  "format": "solid-project",
  "schemaVersion": 1,
  "units": "IP",
  "gridSize": 0.3048,
  "snap": true,
  "northAngle": 30,
  "site": { "name": "Denver", "latitude": 39.75, "longitude": -104.87, "timeZone": -7, "elevation": 1610.26 },
  "rooms": [
    { "id": "…uuid…", "name": "Room 1", "x": 0, "y": 0, "width": 4.2672, "depth": 3.6576,
      "base": 0, "height": 3.048, "typeOverrides": { "east": "externalWall" } }
  ]
}
```

- Save downloads `project.solid.json` (rev 4, D42: Phase 1 has no project name, and the site name names a place, not a file) through a Blob and an `<a download>` link. Both browsers support this, and it needs no File System Access API. Open uses `<input type="file">`.
- `src/model/project.ts` exports `toProjectJson(state)`, `fromProjectJson(text) → ProjectState | { error }` and `validateRoom(value)`, which the clipboard parser reuses (§3.10). The validator is hand-written (no schema library).
- `units`, `gridSize` and `snap` in the file are the project's `settings`. Opening a file uses them and leaves the user preferences alone. A new project takes them from the preferences (R6.3, D24, §3.11).
- Rev 2 (R6.4): `northAngle` and `site` are model data (§3.14). Save always writes both, with `null` for unset site fields. Open accepts a file without them and uses the defaults (0, all null). They are validated with `validateSite` from `src/model/site.ts` (T7). Schema version 1 is not released yet, so it gains these fields without a version bump.
- Rev 2 (R5.13, D26): the file holds **no** derived surface data. Surfaces, boundary conditions, partners and overlaps are recomputed from the rooms after Open, so a file cannot carry links that disagree with its rooms. T17 tests that the derived set after a save/open round trip equals the one before.
- It rejects:
  - a wrong `format`;
  - a `schemaVersion` above 1 ("made by a newer version of solid");
  - a bad number (non-finite, or a size of 0 or less);
  - a duplicate id;
  - an unknown face or type;
  - rev 2: a non-finite `northAngle`, a site field of the wrong type, or a site number outside the ranges of §3.14.
- On error the current project is untouched and the status bar shows the reason.
- Rev 4 (Q18, D41): **Open asks before it discards unsaved changes.** `file.open { text }` first parses and checks the text. A bad file shows its error and asks nothing. A good file, when the project has unsaved changes (the same test as `beforeunload`), asks `Discard the changes to the current project?`, the same `window.confirm` text as New. OK loads the file. Cancel changes nothing: the project, the selection, the undo history and the unsaved-changes state stay as they were, and no status message shows. `file.open { text, discard: true }` skips the question, like `file.new { discard: true }`. In the chooser path the question comes after the file is chosen and read, and before it loads. Tests that open a fixture over unsaved changes pass `discard: true`, because Playwright dismisses dialogs by default and that would cancel the open.
- `beforeunload` warns when the model or the project settings have changed since the last save, open or new.

### 3.9 Mouse gesture bindings (R4.4, owner decision Q3)

Pan, orbit and zoom are mouse gestures, not commands. They are bound in user preferences, never in the shortcut manager. A binding is a set of modifiers (Ctrl, Alt, Shift, Meta) plus one drag button (left, middle or right). A plain left or right button with no modifier is reserved for selection and context actions and cannot be assigned.

**Where it lives (D21):** a small generic module, `packages/keymap/src/gesture.ts`, plus the app's policy in `src/prefs/gestures.ts`.

- In the **package** (T20): the chord data type, its canonical string form, the event conversion, the binding table with defaults and overrides, conflict detection and the overrides parser. This is the same problem the package already solves for keys, and putting it there gives other projects one consistent, dependency-free input-binding library (the owner's reuse goal, R1.2). It is about 200 lines, separate from the keyboard matcher and from `BindingTable`, so keyboard users can ignore it. The standalone check (A11) covers it.
- In the **app** (T21): which gestures exist (`pan`, `orbit`, `zoom`), their defaults, the reserved rule (passed in as `isReserved`), storage inside the user preferences, the camera behaviour (T9) and the Preferences UI (T10).
- Rejected: an app-only model would repeat the package's modifier parsing, formatting and conflict rules in a second format and could not be reused. A third package would add a build, a README and a standalone check for very little code.

```ts
// packages/keymap/src/gesture.ts (T20)
type MouseButton = 'left' | 'middle' | 'right';
interface GestureChord { button: MouseButton; ctrl: boolean; alt: boolean; shift: boolean; meta: boolean }
interface GestureBinding { gesture: string; chord: GestureChord }
type GestureOverrides = Record<string /* gesture id */, string[] /* formatted chords; [] = unbound */>;

parseGestureChord('Shift+Middle'): GestureChord;   // case-insensitive; throws on invalid
formatGestureChord(c): string;                      // canonical 'Ctrl+Alt+Shift+Meta+Left|Middle|Right'
gestureChordFromEvent(e: { button: number; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean })
  : GestureChord | null;                            // button 0 left, 1 middle, 2 right; 3, 4 (back/forward) → null
plainButtons(...b: MouseButton[]): (c: GestureChord) => boolean;   // true for those buttons with no modifier

class GestureTable {
  constructor(opts: { gestures: string[]; defaults: Record<string, string[]>;
                      overrides?: GestureOverrides; isReserved?(c: GestureChord): boolean });
  all(): GestureBinding[]; forGesture(id): GestureChord[]; gestureFor(chord): string | null;
  check(id, chord): { ok: true } | { ok: false; reason: 'reserved' | 'unknown-gesture' };
  set(id, chords: GestureChord[]): void;   // throws on a reserved chord or an unknown gesture
  reset(id?): void;  overrides(): GestureOverrides;
}
findGestureConflicts(bindings: GestureBinding[]): { chord: GestureChord; gestures: string[] }[];
parseGestureOverrides(value: unknown, gestures: string[]): GestureOverrides;   // throws with a clear message
```

**App policy** (`src/prefs/gestures.ts`, T21):

| Gesture | Default | Source |
| --- | --- | --- |
| `pan` | `Middle` | R4.3 |
| `orbit` | `Shift+Middle` | R4.3 |
| `zoom` | `Ctrl+Middle` (drag up/down) | R4.4 lets zoom be a drag. The wheel always zooms as well (R4.3) |
| `drawOnGround` (rev 4) | `Alt+Left` | Q17. Not a camera gesture: held on draw box's first press, it starts the box on the ground (D39) |

- `isReserved = plainButtons('left', 'right')` (R4.4). Plain middle is allowed: it is the default pan.
- A gesture may have zero, one or more chords. One with none shows a note in Preferences ("Orbit has no mouse binding; use the orbit cube or the view shortcuts"). The wheel still zooms.
- The same chord on two gestures is a conflict. The Preferences dialog shows it on both rows and blocks Save, and `prefs.setGestures` refuses it (R4.4 "conflicts are shown").
- A gesture chord never conflicts with a keyboard shortcut: they are different inputs, and the keyboard matcher ignores bare modifier presses.
- Rev 4 (Q17, D39): `drawOnGround` is a **tool modifier**, not a camera gesture. It lives in the same table, so Preferences shows and edits it with pan, orbit and zoom (row "Draw box on the ground", hint "Hold while you start a box to draw on the ground, even over a roof."), the conflict rule covers it, and it is stored in `prefs.gestures`. Its chords must use the **left** button with at least one modifier. Preferences and `prefs.setGestures` refuse other chords with the message "Draw box on the ground needs the left button and a modifier." With no chord, every first press follows T11's rule. The viewport asks the table only for camera gestures (`cameraGestureFor`), so an `Alt+Left` press goes to the tool. Draw box checks the press's chord against the table itself.
- Rev 4, why Alt. Probe on 2026-12-09 in the sandbox, Firefox 159 and Chromium 159: an Alt+left press, click and drag reach the canvas with `altKey` set, all moves arrive, the window keeps focus, and the next key reaches the page. In the app, no default gesture uses the left button, and the only Alt default, `Alt+N` (`file.new`), is a key, so there is no clash (keys and chords never conflict, see above). On macOS, Option+click has no system meaning in a page, while Ctrl+click turns into a right click (K10). Shift+left already toggles the selection (R5.5). Known limits (K17): some Linux desktops move windows on Alt+drag, and ChromeOS turns Alt+click into a right click. There the user rebinds it in Preferences, for example to `Ctrl+Shift+Left`.

### 3.10 Clipboard and paste pipeline (R5.10, owner decisions Q4 and Q6)

Copy and paste will grow (owner, R5.10), so Phase 1 builds **one pipeline** with **pluggable placement strategies**, a **versioned clipboard format** and a **modal preview** whose keys are ordinary commands.

```ts
// src/clipboard/types.ts (T2, types only)
interface ClipboardPayload {
  format: 'solid-clipboard'; version: 1;
  rooms: Room[];                      // absolute SI coordinates, as copied
  bounds: { min: Vec3; max: Vec3 };   // of the copied group, at copy time
}
interface Placement { offset: Vec3 }  // Phase 1: a translation. Later versions may add rotation, mirroring, arrays
interface PasteSession { strategy: string; payload: ClipboardPayload; state: unknown }

// src/clipboard/format.ts (T15a)
makePayload(model, roomIds): ClipboardPayload;
serializePayload(p): string;  parsePayload(value: unknown): ClipboardPayload | { error: string };
//   rejects a wrong format, a version above 1 ("made by a newer version of solid") and bad rooms (validateRoom)

// src/clipboard/pipeline.ts (T15a)
interface PlacementInput { payload: ClipboardPayload; model: Model; settings: ProjectSettings; cursor: GroundPoint | null }
interface PlacementStrategy<S = unknown, O = unknown> {
  id: string;                                    // 'inPlace' | 'atCursor' | 'adjacent'
  parseOptions?(raw: unknown): O;                // options that place at once, e.g. { side: 'east' }, { at: {x, y} }
  start(input: PlacementInput, opts?: O): { placement: Placement } | { preview: S };
  place(state: S, input: PlacementInput): Placement;   // where the ghost is now
  pointer?(state: S, input: PlacementInput): S;        // the cursor moved (transient, not a command)
  act?(state: S, action: string): S;                    // a preview command: 'side.left', 'side.next', ...
  confirmOnClick: boolean;
}
registerStrategy(s); getStrategy(id);
beginPaste(ctx, strategyId, rawOpts?): void;   // places at once, or enters the pastePreview mode
commitPaste(ctx, payload, placement): void;    // the ONLY path that adds pasted rooms
```

**Flow:**

1. **Copy / cut** (`edit.copy`, `edit.cut`): `makePayload` from the selected rooms, then `parsePayload(JSON.parse(serializePayload(p)))`, so the clipboard holds a validated copy by value. `ctx.setClipboard(payload)` stores it in `AppState.clipboard` (not an undo step). Cut also removes the rooms in one `transact`. With only surfaces selected, copy, cut and delete are disabled and do nothing (owner decision Q6).
2. **Paste** (`edit.paste`, `edit.pasteAtCursor`, `edit.pasteAdjacent`): each is a thin command that calls `beginPaste` with its strategy id. If the strategy places at once (in place, or any strategy given options), `commitPaste` runs. Otherwise `ctx.setMode({ kind: 'pastePreview', session })`.
3. **Preview:** the canvas draws the ghost at `strategy.place(...)`. Pointer moves call `strategy.pointer` locally, which updates only the ghost, never the store (like the drag preview, D9). The keyboard's active contexts are `['pastePreview', 'global']` (D22), so the preview's commands own their keys (arrows, PageUp/PageDown, Tab, Enter, Esc). Other shortcuts still match, but the mode guard (D23) lets only view commands and dialog completion run (rev 5, D49: `keymap.apply` and `dialog.close`, which change no model; `keymap.openManager` stays idle-only), and the rest report "Finish or cancel the paste first", from the keyboard and the toolbar alike. Gestures (pan, orbit, zoom), view commands and dialog completion still work.
4. **Confirm:** `paste.confirm` (Enter, or a plain left click when `confirmOnClick`) takes the current placement, using the cursor from `ui.pointerGroundPoint()`, then runs `commitPaste` and returns to `idle`. **Cancel:** `paste.cancel` (Esc) returns to `idle` with no change and no undo step.
5. **Commit:** one `transact('Paste')` adds `duplicateRooms(payload.rooms, placement.offset)` and selects the new rooms. Every paste mode ends here, so undo, naming and selection behave the same for all of them.

**Strategies in Phase 1:**

| Strategy | Command, default | Preview | Placement |
| --- | --- | --- | --- |
| `inPlace` | `edit.paste`, `Ctrl+V` | none | offset (0, 0, 0): exactly on the originals |
| `atCursor` | `edit.pasteAtCursor`, `Ctrl+Shift+V` | ghost follows the cursor; a click or Enter places it; Esc cancels | the group's bounding-box south-west corner goes to the snapped cursor ground point; z is unchanged. Before the pointer has been over the canvas, the ghost sits on the originals. Options `{ at: {x, y} }` place at once |
| `adjacent` | `edit.pasteAdjacent`, `p a` | ghost beside the originals; side keys or the cycle key move it; Enter or a click places it; Esc cancels | the group is shifted by its own bounding-box size along the chosen side, so it touches the originals' bounds. Sides (D25): right = east +x, left = west −x, back = north +y, front = south −y, above = +z, below = −z. It starts on the right. The cycle order is right, back, left, front, above, below. Options `{ side }` place at once |

Positions are relative to the copy-time bounds, so pasting after a cut, or after the originals have moved, uses where they were when copied.

**Adding a mode later** means a new strategy file, one `registerStrategy` call and one thin command with its default keys. The pipeline, the format and the other strategies do not change. A later version of the format (for example to put the payload on the system clipboard, or to carry rooms between projects) gets `version: 2`, and `parsePayload` keeps reading version 1.

### 3.11 User preferences (R6.3, owner decision Q5)

The browser keeps one preferences record, separate from the keyboard bindings (`solid.keymap.v1`, §3.3):

```json
{ "format": "solid-prefs", "version": 1,
  "units": "IP", "gridSize": 0.3048, "snap": true,
  "gestures": { "orbit": ["Alt+Right"] } }
```

- **Store** (`src/prefs/`, T21): localStorage key `solid.prefs.v1`. `parsePrefs` fills a missing field with its built-in default (so fields added later get defaults), ignores unknown keys, and replaces an invalid field with its default. A wrong `format`, a newer `version` or unreadable JSON gives all defaults. Each case is reported once in the status bar, and the app never fails to start because of it. The store saves whenever `state.prefs` changes.
- **New and opened projects** (D24):
  - at startup and on `file.new`, the project's units, grid size and snap come from the preferences;
  - `file.open` uses the values saved in the file and does **not** change the preferences;
  - an explicit change (the units and grid commands, or Save in the Preferences dialog) goes through `ctx.setProjectSettings`, which writes the current project **and** the preferences, so the next new project starts with what the user last chose. It is not an undo step, and it marks the project as changed.
- **Gesture bindings** are in the same record (`gestures`, overrides only, §3.9) and change only through `ctx.setPrefs`.
- **Loading gestures stored before T24 (rev 5, Q19, D46, T27).** T21's load rule drops every gesture override when they conflict. Records stored before T24 may bind a camera gesture to `Alt+Left`, which is now the `drawOnGround` default. So `parseGestures` first tries the overrides as stored. If that fails with a conflict, the record has no `drawOnGround` entry, and the overrides pass with `drawOnGround: []` added, the load keeps them that way: `drawOnGround` is unbound, every other override stays, and one status message says `Preferences: "Alt+Left" is bound to orbit, so "Draw box on the ground" has no chord now. Pick one in Preferences.` (with the actual chord and gesture). Otherwise T21's rule applies unchanged. Loading never writes the record. The key stays `solid.prefs.v1` and the version stays 1, because the record shape does not change.
- **Commands** (T21): `prefs.open` (`o p`), `prefs.apply { units?, gridSize?, snap?, gestures? }` (the dialog's Save: validates everything, then writes once), `prefs.setGestures { gesture, chords }`, `prefs.resetGestures { gesture? }`, `grid.setSize { size }`, `grid.toggleSnap`, `units.toggle`, `units.setIP`, `units.setSI`.
- **Two stores on purpose:** resetting or importing keyboard shortcuts never touches units, grid or gestures, and the other way round. SPEC asks for export/import of keyboard bindings only (R3.7), so preferences have no export in Phase 1.

### 3.12 Decisions

| # | Decision | Reason |
| --- | --- | --- |
| D1 | npm workspaces. The app sits at the repo root, the package in `packages/keymap` | Simplest layout, and npm is already available. The app resolves `@solid/keymap` to the package source through a Vite/Vitest alias and TS project references, so there is no build step during dev |
| D2 | The keymap package builds on its own with `tsc` to `dist/` (ESM + `.d.ts`) | A11 and R1.2: usable without the rest of solid |
| D3 | Only commands can change state (`CommandContext`), enforced by lint | R2.2/A12 becomes structural, not a matter of discipline |
| D4 | Plain Three.js, managed imperatively. No react-three-fiber | Pointer moves and drags never go through React reconciliation (R4.6). React renders panels only |
| D5 | Our own camera controller, not `OrbitControls` | Rebindable modifier + button gestures for pan, orbit and zoom (R4.4), and an orbit pivot from the selection, do not fit OrbitControls' fixed mappings |
| D6 | Letters and digits come from `KeyboardEvent.code`, named keys from `key` | Shift and macOS Option change `key` (`ß`), which would break modifier shortcuts. `code` stays stable (§2) |
| D7 | A combo runs only on a complete match, never on a unique prefix | Predictable behaviour. It matches R3.3 ("no longer shortcut starts with them") |
| D8 | Undo stores whole immutable snapshots of the model | 50 rooms are a few KB. It is exact, with no inverse operations to get wrong |
| D9 | The drag preview and the paste ghost stay outside the store. One command runs on release or confirm | One drag or one paste = one undo step (R2.3), and still a single command path |
| D10 | Shared walls move as the transitive set of coplanar linked faces | Keeps every adjacency along that plane (R5.8), including three or more rooms in a row |
| D11 | Up/Right push a selected surface out, Down/Left pull it in. With whole rooms selected, arrows move them in plan (Up = north, +y). Reassignable like every binding | Owner decision Q2 (2026-12-08) |
| D12 | One paste pipeline with pluggable placement strategies (§3.10): `edit.paste` = paste in place (`Ctrl+V`), `edit.pasteAtCursor` = ghost at the cursor (`Ctrl+Shift+V`), `edit.pasteAdjacent` = ghost beside the originals (`p a`). Every paste ends in one `commitPaste` | R5.10 and owner decision Q4. New modes plug in without touching the others, and A6 holds because every mode is a command |
| D13 | The clipboard is internal to the app (`AppState.clipboard`), in a versioned format (`solid-clipboard` v1) | The async Clipboard API needs permissions and behaves differently in Firefox. The version lets a later phase use the system clipboard or paste between projects without breaking old data |
| D14 | Units, grid size and snap are saved in the project file **and** in the user preferences (`solid.prefs.v1`). Gesture bindings are in the preferences. Keyboard bindings are in `solid.keymap.v1` | R6.3 and owner decision Q5. Separate stores keep keyboard reset/import from touching preferences |
| D15 | Selection changes are not undo steps, but each undo step restores the selection it had | Common CAD behaviour, and undo stays one step per model change |
| D16 | Dialogs are modal. Shortcuts are paused while one is open, and Esc closes it | Typing in the manager or Preferences must never run commands |
| D17 | e2e in CI: headed Firefox under Xvfb plus real Chrome (preinstalled), in one job | Both SPEC browsers are tested on every PR at no download cost for Chrome. Headless Firefox has no WebGL here |
| D18 | Commands self-register through `import.meta.glob`, and defaults and toolbar entries live on the command | No shared registration file for parallel tasks to collide on |
| D19 | TypeScript: the newest version that `typescript-eslint` supports (7.x if supported, else the latest 5.x/6.x) | The lint toolchain must parse the code. T1 records the versions it chose |
| D20 | Node 24 in CI, `engines.node: "^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0"` (rev 2: matches T1's implementation, from the T1 assessment) | The current LTS. The range admits only the Node lines the toolchain supports, at their current patch levels |
| D21 | The gesture-binding model is a separate module in `packages/keymap` (`gesture.ts`). The gesture list, defaults, reserved rule, storage, camera and UI stay in the app | Same problem as key bindings (modifiers, canonical strings, overrides, conflicts), reusable by other projects, no dependencies, covered by the standalone check. See §3.9 for the rejected options |
| D22 | Key bindings have a **context** (default `global`). The matcher takes the active contexts, most specific first; the dispatcher uses `['pastePreview', 'global']` while a preview shows | Preview keys must be reassignable bindings (R5.10) that reuse Arrow keys, Enter, Tab and Esc without conflicting with nudge and selection, and without stealing Tab when no preview shows. Layering keeps view shortcuts working during a preview. Rev 3: SPEC R3.9 now requires contexts, and D34 and D35 build on this decision |
| D23 | Modal modes (`state.mode`) with a registry-level mode guard. Commands declare the modes they may run in | During a preview, a toolbar click or a stray shortcut cannot change the model under the ghost. Later modal tools can reuse it |
| D24 | Units, grid and snap are settings, not undo steps. Explicit changes write the project and the preferences together. Opening a file never changes the preferences | R6.3: new projects start from what the user last chose, and opened projects keep their own values. Undoing a unit switch would leave project and preferences out of step |
| D25 | Paste adjacent sides follow the plan view: Right/Left = east/west, Up/Down = north/south (back/front, as for room nudges), PageUp/PageDown = above/below | Matches D11's room move and the orbit cube's Front (looking from −y). All of them are rebindable |
| D26 | (rev 2) Surfaces, boundary conditions, partners and overlaps are **derived** from the rooms by one pure function, `deriveSurfaces(model)`, memoized per model object. Nothing derived is stored in the model, the undo history or the project file | R5.13 requires links that stay correct through every edit, undo and redo. Every edit and every undo yields a model, and the derivation is a function of it, so the links cannot go stale. Undo restores the same model object (D8), so it even hits the memo |
| D27 | (rev 2) A surface's id is `<roomId>:<face>`, and partners refer to surface ids | Stable through edits and save/open with no stored ids. Phase 1 has no splitting, so there is exactly one surface per face |
| D28 | (rev 2) Vertices go counterclockwise as seen from outside, starting at the upper-left corner for walls and at the plan north-west corner for tops and bottoms (§3.13 table). One helper builds both surface polygons and overlap polygons | EnergyPlus GlobalGeometryRules `UpperLeftCorner` + `Counterclockwise` (V2). With one helper, a partner's overlap is our overlap in reverse order, which is the shape an EnergyPlus interzone pair needs (V1) |
| D29 | (rev 2) The automatic type comes from the partner links: a wall or top with at least one partner is internal or a ceiling. The shared-wall push (D10) uses the same links. Links are geometric and ignore type overrides | One adjacency rule for type, boundary condition and push, so they can never disagree. R5.13 keeps the boundary condition separate from the (overridable) type |
| D30 | (rev 2) Boundary condition: `surface` if the surface has a partner; otherwise `ground` for a bottom with base elevation ≤ EPS (0 or below grade); otherwise `outdoors`. Type overrides never change it | R5.13. A partly shared surface is `surface` because R5.4 keeps it whole with one type; its exterior part becomes its own piece when a later phase splits it. Negative base elevations: Q13 |
| D31 | (rev 2) `northAngle` and `site` live in `Model`, so `transact` makes their edits undoable (D8). They are not `ProjectSettings` and not user preferences. `northAngle` has EnergyPlus's Building North Axis meaning, and the site fields have `Site:Location`'s meanings and ranges | R6.4 says the edits are undoable commands, while settings and preferences are not undo steps (D24). Matching EnergyPlus exactly makes a later export a copy, not a conversion (V4, V5) |
| D32 | (rev 2) Site and north angle are edited in a modal **Project settings** dialog with a draft. Save runs one command, `project.applySettings`, which is one undo step. It is its own task, T22, in lane 2 after T17 | Lane 2 idled for one task after T17 (waiting for T12), so T22 costs no schedule time. T14 (the Inspector, the other candidate) is on the critical path and already grows with R5.13. T17 stays focused on file I/O, and T22 needs T17's save/open for its round-trip test. A draft with one Save gives one undo step for one dialog visit, like the Preferences dialog |
| D33 | (rev 2) `docs/ENERGYPLUS_INTERFACE.md` and `docs/FLUID_INTERFACE.md` are written together in their own docs task, T23, instead of in T19 | The EnergyPlus note needs domain reading, and the two notes must agree on the load hand-off (R7.4). A separate docs-only task runs beside T18 with no file overlap and keeps T19 to one session |
| D34 | (rev 3) A command's keyboard context is command metadata (`Command.keyContext`, T2). `BindingTable` takes an optional command → context map (`opts.contexts`), and the app builds it from `registry.list()` (T8). **T4** adds the map to the package | R3.9: a command's context "is known even when the command has no default shortcut". Deriving it from the defaults (T3) would put a no-default `pastePreview` command in `global` the first time the user binds it. The owner agreed (Q16). Rejected: a registry rule that every command outside `global` must have defaults, because it forbids exactly the command R3.9 describes. Why T4: T3 is in fix round 1 and must not grow; T4 has not started, is next in the keymap lane, is small, and its matcher is the first consumer of `Binding.context`; T5 then documents the option in the README with the rest of the API; T8 is app code and already large, and a package change there would mix the package and the app in one PR |
| D35 | (rev 3) The shortcut manager shows a context tag on every binding chip, a "shared" marker on keys that are also bound to a command in another context, and a key search that lists every command on the captured keys across all contexts, each with its context. Conflicts stay per context (D22) and are the only thing that blocks Save | R3.6 and A9 as amended: a cross-context share is allowed and must be visible, and must not look like an error. A separate marker style keeps a share apart from a conflict at a glance |
| D36 | (rev 4) Press ownership: a tool press belongs to the tool that got the down. Its moves, up, click and cancel go to that tool. If tools turn off during the press, the press is cancelled at once and the rest of it goes nowhere | Moves sent to another tool would split one drag across two tools (n1). Finishing a press inside a paste preview would run a command the mode guard refuses, or let the release confirm the preview by accident (n2) |
| D37 | (rev 4) An async command's run event covers only the part before its first `await`. Work after an `await` goes back through `registry.run` | Every state change keeps its own run event, mode check and undo step (rule B, A12) |
| D38 | (rev 4) Mixed selections. Nudge: if any room is selected, the selected rooms move and the selected surfaces stay; otherwise each selected surface is pushed. Rev 5 closure (decided in the T13 assessment, PR #28, built in T13): when several selected surfaces belong to one partner set (D10), that set moves **once** per run, in the direction of the first selected surface of the set in selection order. Drag: starts only on a surface that is itself selected, and moves only that surface. Inspector: one item shows its fields; more show counts by kind. Copy, cut and delete: the selected rooms only. After cut or delete, the selection keeps only items whose room still exists. Shift-click on empty space keeps the selection | Each action has one clear target. R5.7 already moves a selected room as a whole, and R5.10 says the clipboard holds rooms |
| D39 | (rev 4) The ground modifier is the gesture-table entry `drawOnGround`, default `Alt+Left`, left button plus a modifier only, read by draw box on its first press | Owner decision Q17: editable in Preferences under the existing gesture rules, with conflict checks for free. Alt is free in the app and on macOS and Windows (§3.9, K17) |
| D40 | (rev 4) One ray host (`PickHost.rayAt`) serves picking, draw box and the drag. Draw box's first-press elevation uses picking's nearest-hit helper. On an exact tie a front-facing face wins, then a top face over a wall, then model order | One place decides which face is under the cursor, so draw box and selection never disagree (T12 follow-up F3). T13 builds it because its drag needs the ray |
| D41 | (rev 4) `file.open { text }` asks before discarding unsaved changes, after the text is checked and before it loads. `discard: true` skips the question | Owner decision Q18. Checking first means no question for a file that cannot open anyway |
| D42 | (rev 4) The saved file is `project.solid.json` | Phase 1 has no project name. SPEC R6.2 names no file, and the site name describes a place |
| D43 | (rev 4) `selection.clear` stays enabled when the selection is empty | Esc is pressed often. A disabled command would show "Clear selection is not available now" on every extra Esc (T12 follow-up F4, declined) |
| D44 | (rev 4) `sameData` stays private in `src/features/file/dirty.ts` | It has one user. The first task that needs a deep compare elsewhere moves it to a pure `src/model/equal.ts` in that task |
| D45 | (rev 4) The T5 keymap follow-ups (card t_11635abb) become T26. No CI step is added | CI's `npm test` already runs the package's own tests with the package's own self-contained config (the root `vitest.config.ts` lists `packages/keymap` as a project), and `check:keymap` checks the tarball. Another step would run the same tests again and cost CI minutes |
| D46 | (rev 5, owner decision Q19 = a) Loading stored preferences: when the gesture overrides conflict **only** with the *default* `drawOnGround` chord, `drawOnGround` loads unbound (an empty override) and the user's other overrides stay. The status bar names the chord and the camera gesture that holds it. Every other conflict, including one with a chord the user set for `drawOnGround`, keeps T21's rule (all gesture overrides fall back to the defaults). The stored record is not rewritten on load. The next change to any preference saves the whole record (T21's saver), with the empty override, so the message stops then. The format stays `solid.prefs.v1`, version 1, so this is not a schema migration | A camera override that predates T24 is the user's choice and costs nothing to keep. A modifier for one tool is easy to rebind. The record shape does not change, so a version bump would only add a code path. Not writing on load keeps T21's rule that only explicit changes write preferences |
| D47 | (rev 5, T14 design note D3) A press on the canvas takes the keyboard focus. If the focused element is outside the viewport, the viewport blurs it on `pointerdown`, before the tool runs. A focused element inside the viewport (the T11 height prompt) keeps its focus | The T14 assessment saw the focus stay in a field after a canvas click: the viewport cancels the press's default action (`preventDefault`), and that action is what moves the focus. A text field, a select or a toolbar button outside the canvas then keeps the keys after the user has clicked the canvas: arrows change a surface type, and shortcuts do nothing. T14 fixed only its own Inspector fields. One rule in `Viewport.tsx` covers every current and future control. The height prompt must keep its digits |
| D48 | (rev 5) e2e reads of canvas state poll for up to 10 s and move the mouse again on a null cursor read (§3.7). It records the owner-approved, test-only fix in PR #35 (merged 5bf4672) as a rule for new specs | Software WebGL in CI can lag a frame or clear the cursor tracker between reads. A single read made both browsers flaky. A wrong value still fails when the poll times out |
| D49 | (rev 5, T15b design note DN2) During a paste preview, the commands that run are the preview's own, the view commands and dialog completion: `keymap.apply` and `dialog.close` (T8, T16; `keymap.openManager` stays idle-only, so the shortcut manager cannot be opened during a preview). §3.10 and Q10 now say so. The code does not change | These commands change no model, so they cannot disturb the ghost. A dialog that is open when a preview starts can still be finished or closed. Blocking them would leave the user stuck in a dialog |
| D50 | (rev 5) Declined follow-ups. (1) No spike on a spurious `pointerleave` in Firefox (PR #35 design note): it is unproven, seen only under xvfb with no window manager, and its worst effect ends at the next mouse move. The owner watches for it on the Mac (§9 item 11, K18). (2) T13 N3, the selection highlight that stays at the stored wall position during a drag preview: cosmetic, gone at release, and `sceneSync.ts` belongs to T18 now. T19 lists it as a known limit. (3) T15b n2 and n3 (stronger e2e checks for AC9 and AC1): the assessment accepted the current checks, and unit tests cover the maths | Each would cost a task or CI time for little user value. Each has a trigger or a note that brings it back if it starts to matter |

### 3.13 EnergyPlus-ready surfaces (R5.13, rev 2)

Room loads will later come from EnergyPlus, so the Phase 1 model provides what an export needs (R5.13): a polygon and outward normal per surface, an outside boundary condition, and for every room-facing surface its partner surfaces and the overlap with each. Phase 1 still does not split surfaces (R5.4) and has no export.

**Derived, not stored (D26).** The rooms stay the only source of truth. `deriveSurfaces(model)` in `src/model/surfaces.ts` (T6) computes everything below. It is pure and memoized on the `model.rooms` array object (a `WeakMap`), so site and north edits, which keep the same `rooms` array, do not recompute it. Every consumer (typing, push, the canvas colours, the Inspector, the e2e hook, a later export) reads it from there.

```ts
// src/model/surfaces.ts (T6)
type SurfaceId = string;                         // `${roomId}:${face}` (D27)
type BoundaryCondition = 'outdoors' | 'ground' | 'surface';
interface Partner {
  surfaceId: SurfaceId; roomId: string; face: FaceKey;  // the facing surface of another room
  overlap: readonly Vec3[];   // in THIS surface's plane, counterclockwise seen from outside THIS surface (D28); 4 vertices
  area: number;               // m², rounded to 1e-6
  full: boolean;              // the overlap covers this whole surface (each bound within EPS)
}
interface Surface {
  id: SurfaceId; roomId: string; face: FaceKey;
  vertices: readonly Vec3[];  // 4, counterclockwise seen from outside (D28)
  normal: Vec3;               // unit outward normal
  area: number;               // m²
  type: { auto: SurfaceType; effective: SurfaceType; overridden: boolean };
  boundary: BoundaryCondition;   // D30; read-only, never overridden
  partners: readonly Partner[];  // non-empty exactly when boundary === 'surface';
                                 // ordered by the partner room's index in model.rooms, then FACE_ORDER
}
interface SurfaceSet {
  all: readonly Surface[];                 // model.rooms order, then FACE_ORDER = bottom, top, north, south, east, west
  get(id: SurfaceId): Surface | undefined;
  ofRoom(roomId: string): readonly Surface[];
}
deriveSurfaces(model: Model): SurfaceSet;
surfaceId(roomId: string, face: FaceKey): SurfaceId;
rectPolygon(face: FaceKey, plane: number, u: [number, number], v: [number, number]): Vec3[];  // the one vertex-order helper

// src/model/invariants.ts (T6)
checkSurfaceInvariants(model: Model, set?: SurfaceSet): string[];   // [] when every invariant holds
```

**Vertex order (D28, verified against EnergyPlus, V2).** For a room with x0 = `x`, x1 = `x + width`, y0 = `y`, y1 = `y + depth`, z0 = `base`, z1 = `base + height`:

| Face | Outward normal | v1 | v2 | v3 | v4 |
| --- | --- | --- | --- | --- | --- |
| south | −y | (x0, y0, z1) | (x0, y0, z0) | (x1, y0, z0) | (x1, y0, z1) |
| east | +x | (x1, y0, z1) | (x1, y0, z0) | (x1, y1, z0) | (x1, y1, z1) |
| north | +y | (x1, y1, z1) | (x1, y1, z0) | (x0, y1, z0) | (x0, y1, z1) |
| west | −x | (x0, y1, z1) | (x0, y1, z0) | (x0, y0, z0) | (x0, y0, z1) |
| top | +z | (x0, y1, z1) | (x0, y0, z1) | (x1, y0, z1) | (x1, y1, z1) |
| bottom | −z | (x0, y1, z0) | (x1, y1, z0) | (x1, y0, z0) | (x0, y0, z0) |

- Walls start at the upper-left corner as seen from outside and run upper-left, lower-left, lower-right, upper-right. That is EnergyPlus's `UpperLeftCorner` + `Counterclockwise`. The south row is the I/O Reference's own example, `(0,0,H) (0,0,0) (A,0,0) (A,0,H)`.
- Tops and bottoms start at the plan north-west corner (EnergyPlus allows any start for horizontal surfaces) and run counterclockwise as seen from above (top) or from below (bottom).
- The right-hand rule on (v2 − v1) × (v3 − v2) gives the outward normal in every row. A test checks this with Newell's method for every face.
- `rectPolygon` builds every row from a face, its plane coordinate and its two in-plane ranges. Surfaces and overlaps both use it, so a matched pair's overlaps are the same four points in reverse order (exactly reversed for walls, reversed and rotated to the same start for tops and bottoms).

**Partners and overlaps.** For each pair of rooms A, B (A before B in `model.rooms`) and each opposite face pair (A east, B west), (A west, B east), (A north, B south), (A south, B north), (A top, B bottom), (A bottom, B top):

```
pa, pb   = the plane coordinates of the two faces (east: x + width, west: x, north: y + depth,
           south: y, top: base + height, bottom: base)
if |pa − pb| > EPS: no partner                             // not in the same plane (a 1 cm gap is not shared)
(u, v)   = the in-plane axes: (y, z) for east/west, (x, z) for north/south, (x, y) for top/bottom
u0 = max(A.u0, B.u0); u1 = min(A.u1, B.u1); v0, v1 likewise
if u1 − u0 ≤ EPS or v1 − v0 ≤ EPS: no partner             // edge-only, corner-only or no contact
A's face gets partner B's face with overlap rectPolygon(A's face, pa, [u0, u1], [v0, v1])
B's face gets partner A's face with overlap rectPolygon(B's face, pb, [u0, u1], [v0, v1])
area = (u1 − u0)(v1 − v0); full = the overlap's bounds equal that surface's bounds within EPS
```

- Only opposite-facing faces can be partners. Two coplanar faces that face the same way (possible only with overlapping volumes, K7) are not partners.
- Each overlap lies in its own surface's plane (R5.13 "in the surface's plane"). When the planes differ by less than EPS, the two overlaps differ by that much too.
- The cost is O(n²) room pairs with six cheap checks each: about 7,400 checks for 50 rooms, well under 1 ms.
- Revision 1's typing rule used exactly this test, so revision 2 changes no typing result (D29).

**Boundary condition (D30).** `surface` when the surface has at least one partner. Otherwise `ground` for a `bottom` whose base elevation is ≤ EPS, and `outdoors` for everything else (walls, tops, and floors above grade with nothing below). A partly shared surface is `surface`, like its type (R5.4). The type override never changes it: a wall overridden to internal with no partner is still `outdoors`, and the Inspector says so (T14).

**Invariants** (`checkSurfaceInvariants`, used by the unit tests of T6, T7 and T18 and by every e2e step through `__solid.surfaces()`):

1. Every room has exactly six surfaces, with ids `<roomId>:<face>`.
2. Each polygon has 4 vertices on its face's plane. Its Newell normal equals `normal`, which is a unit axis vector pointing away from the room's centre.
3. `area` equals the face's width × height and is positive.
4. Symmetry: B's face is a partner of A's face exactly when A's face is a partner of B's face, with the same area, and the overlap of one is the overlap of the other reversed (same points within EPS, reverse cyclic order).
5. Every overlap lies inside both surfaces' rectangles and is longer than EPS on both sides.
6. `boundary` follows D30, and `partners` is non-empty exactly when `boundary` is `surface`.
7. `type.auto` follows D29, and `type.effective` is the override when there is one.
8. `full` is true exactly when the overlap's bounds equal the surface's bounds within EPS.

**Unit-test fixtures** (SI, 1 m grid; `box(x, y, width, depth, base = 0, height = 3)`). T6 asserts every expectation below and the invariants on every fixture:

| ID | Rooms | Expected |
| --- | --- | --- |
| S1 single | A = box(0, 0, 4, 3) | Floor `ground`, four external walls and a roof, all `outdoors`, no partners. South wall vertices (0,0,3) (0,0,0) (4,0,0) (4,0,3), the I/O Reference example with A = 4, H = 3 |
| F1 full wall | A, B = box(4, 0, 4, 3) | A:east ↔ B:west, area 9, `full` on both. A:east overlap (4,0,3) (4,0,0) (4,3,0) (4,3,3); B:west overlap (4,3,3) (4,3,0) (4,0,0) (4,0,3), A's reversed. Both internal walls, `surface` |
| P1 partial in plan | A, B = box(4, 1, 4, 4) | Overlap y 1–3, z 0–3, area 6, partial on both (A:east is 9 m², B:west 12 m²). Both internal, `surface` |
| P2 partial in height | A, B = box(4, 0, 4, 3, base 1) | Overlap y 0–3, z 1–3, area 6, partial on both. B:bottom `outdoors` (base 1, nothing below) |
| C1 corner only | A, B = box(4, 3, 4, 3) | The rooms touch only along the vertical line x = 4, y = 3: no partners anywhere. A:east, A:north, B:west and B:south are external and `outdoors` |
| C2 tolerance | A with B = box(4, 2.9996, 4, 3), then with B = box(4, 2.999, 4, 3) | A 0.4 mm overlap is no partner. A 1 mm overlap is a partner with area 0.003 m² |
| C3 gap and same facing | A with B = box(4.01, 0, 4, 3), then with B = box(2, 0, 2, 3) | A 1 cm gap: no partner. B inside A (overlapping volumes): A:east and B:east are coplanar but face the same way, so no partner |
| R3 three in a row | A, B, C = box(0, 0, 4, 3), box(4, 0, 4, 3), box(8, 0, 4, 3) | A:east ↔ B:west and B:east ↔ C:west, all full. B has two internal walls with one partner each. A:west, C:east and every north and south wall are `outdoors` |
| T2 two partners on one wall | L = box(0, 0, 4, 6), R1 = box(4, 0, 4, 3), R2 = box(4, 3, 4, 3) | L:east has two partners, R1:west (y 0–3) and R2:west (y 3–6), 9 m² each, partial for L and full for R1 and R2. R1:north ↔ R2:south, full, 12 m² |
| ST1 stacked | A, U = box(0, 0, 4, 3, base 3) | A:top ↔ U:bottom, 12 m², full. A:top is a ceiling and U:bottom a floor, both `surface`. A:bottom `ground`, U:top roof `outdoors`. A:top overlap (0,3,3) (0,0,3) (4,0,3) (4,3,3); U:bottom overlap (0,3,3) (4,3,3) (4,0,3) (0,0,3) |
| ST2 stacked, partial | A, U = box(2, 1, 4, 4, base 3) | Overlap x 2–4, y 1–3, area 4, partial on both, both `surface`. A:top overlap (2,3,3) (2,1,3) (4,1,3) (4,3,3); U:bottom overlap (2,3,3) (4,3,3) (4,1,3) (2,1,3) |
| ST3 one over two | A, B from F1, U = box(0, 0, 8, 3, base 3) | U:bottom has two partners, A:top and B:top, 12 m² each, partial for U and full for A and B |
| ST4 gap, raised, below grade | U = box(0, 0, 4, 3, base 3.01) over A; a lone box at base 2; a lone box at base −3 | 1 cm gap: no partner, A:top roof `outdoors`, U:bottom `outdoors`. Raised: bottom `outdoors`. Below grade: bottom `ground` (Q13) |

**Kept correct through every change.** Every edit (draw, push, drag, nudge, move, duplicate, paste, cut, delete, property edits) produces a new model, and undo and redo restore earlier model objects (D8), so `deriveSurfaces` always describes the current rooms. T7 proves it with a seeded random sequence of operations and with undo/redo through the real history. T14 and T15a prove it in the browser. Save and Open keep it too, because the derived set is recomputed from the saved rooms (§3.8, T17).

**Later splitting (informative, not Phase 1).** An export splits each surface S with partners P1…Pk into one matched piece per partner, which is S's overlap with that partner and names the partner's matching piece as its Outside Boundary Condition Object (the same points reversed, V1), plus the rest of S cut into rectangles, each with the non-partner rule (`outdoors` or `ground`). With overlapping volumes (K7) the overlaps of one surface can overlap each other, so an export must reject or resolve those first. T23 writes this up.

### 3.14 Site and orientation (R6.4, rev 2)

- **Data:** `model.northAngle` and `model.site` (§3.5). They are model data, so edits are undo steps through `transact` (D31). They are not user preferences: a new project starts with `northAngle` 0 and an empty site, and opening a file uses the file's values.
- **Meaning:** `northAngle` is EnergyPlus's Building North Axis: degrees, clockwise positive, from true north to the model's +y axis (V4). The site fields are `Site:Location`'s (V5). Phase 1 uses them for nothing else (no north arrow, no sun position).
- **Validation** (`src/model/site.ts`, T7), used by the commands (T22) and the file loader (T17):

  | Field | Unit | Allowed | Empty |
  | --- | --- | --- | --- |
  | `northAngle` | degrees | any finite number, stored normalized to [0, 360) and rounded to 1e-6 (−30 → 330, 360 → 0, 400 → 40) | 0 |
  | `site.name` | text | trimmed, at most 100 characters | `null` |
  | `site.latitude` | degrees, north positive | −90 to 90 | `null` |
  | `site.longitude` | degrees, east positive | −180 to 180 | `null` |
  | `site.timeZone` | hours from GMT, west negative | −12 to 14 (decimals allowed, for example 5.5) | `null` |
  | `site.elevation` | metres (shown in project units) | −300 to below 8900 | `null` |

  The ranges are the EnergyPlus IDD's, so a later export never has to reject a value solid accepted.
- **Operation** (T7): `setSiteSettings(model, { northAngle?, site? })` returns the same model object when nothing changes (no undo step), and otherwise a new model that keeps the same `rooms` array (so `deriveSurfaces` is not recomputed).
- **Commands** (T22): `project.openSettings` (`p s`, toolbar "Project settings") opens the dialog. `project.applySettings { northAngle?, site? }` validates everything, returns `bad-args` with the field and its range on error, and otherwise runs one `transact('Project settings')`. Without arguments it opens the dialog (no-argument rule).
- **Dialog** (T22, `src/ui/ProjectSettingsDialog.tsx`, modal, D32): a north angle field and the five site fields, each blank when unset. It works on a draft with inline validation, and Save is disabled while a field is invalid. Save runs `project.applySettings` once; Cancel and Esc discard the draft. Elevation is shown and typed in the project's units. Two notes: "Units, grid and snap are in Preferences" and "solid keeps these for a later EnergyPlus export. Phase 1 does not use them."

---

## 4. Rules for every task

- **A. Scope.** A task changes only the files in its **Files** list. A small edit elsewhere is allowed only when typecheck, lint or the build needs it, and the PR explains it.
  - Shared-file owners:
    - `package.json` / `package-lock.json`: T1, later tasks only to add a dependency they need, never in parallel;
    - `.github/workflows/ci.yml`, `playwright.config.ts`, `vitest.config.ts`, `eslint.config.js`: T1 only;
    - `src/App.tsx` (layout regions): T1 only;
    - `src/core/**`: T2;
    - `src/clipboard/types.ts`: T2 (types only), then T15a;
    - `src/testing/hook.ts`: T2, extended by T9, T11 (rev 2: `surfaces()`), T12, T15b and T18 in sequence;
    - `src/main.tsx`: T1, T2, T21, T8, in that order, rev 5: then T15b (DN1, recorded after the fact: T15b wired the paste preview there);
    - `src/canvas/Viewport.tsx`: T1 stub, then T9, T11 (tool wiring and legend), rev 4: T13 (one ray host), T24 (camera-only gesture lookup), then T15b (paste preview routing; cancel a press when a preview starts), rev 5: then T28 (blur a focused element outside the viewport, D47);
    - `src/features/clipboard/commands.ts`: T15a, then T15b, rev 5: then T28 (strategy typing, n6);
    - `src/ui/DialogHost.tsx`: T1 stub, T8, then T22 (rev 2: the `project` dialog);
    - rev 2: `src/model/surfaces.ts` and `src/model/invariants.ts`: T6, then T18 only for a measured perf fix;
    - rev 2: `src/model/site.ts`: T7;
    - rev 3: `packages/keymap/src/keymap.ts`: T3, then T4 (the context map only);
    - rev 3: `src/keyboard/bindings.ts`: T8. T16 only calls it (`createDraft()`, `apply`, `export`, `import`).
    - rev 4: `src/canvas/pointer.ts`: T9, T11, then T13 (moves to the press owner), then T15b (cancel when tools turn off);
    - rev 4: `src/canvas/picking.ts` and `src/canvas/tools/select.ts`: T12, then T13;
    - rev 4: `src/canvas/tools/drawBox.ts`: T11, then T13 (ray host and nearest-hit helper only), then T24, rev 5: then T15b (DN1, recorded after the fact: Esc yields to a paste preview);
    - rev 4: `src/prefs/gestures.ts`, `src/ui/prefs/**`, `src/ui/PreferencesDialog.tsx` and `src/features/prefs/commands.ts`: T21 and T10, then T24, rev 5: then T27 (`gestures.ts` for a helper only; the dialog only if T27 finds a gap);
    - rev 5: `src/prefs/schema.ts`: T21, then T27;
    - rev 5: `e2e/paste-preview.spec.ts`: T15b, then T28;
    - rev 4: `src/features/file/**` and `e2e/file*.spec.ts`: T17, then T25;
    - rev 4: `packages/keymap/README.md`: T5, then T26, then T19. The root `README.md`: T19 only.
  - Later tasks fill in their own components and files, which T1 created as stubs.
- **B. Commands only.** UI, canvas and keyboard code may read state (`useAppState`, `getState`, `subscribe`) and call `registry.run`. They may not import `src/core/store.ts`'s write functions or `src/core/history.ts`. ESLint `no-restricted-imports` enforces this for `src/ui/**`, `src/canvas/**`, `src/keyboard/**`, `src/prefs/**`, `src/clipboard/**` and every file under `src/features/**` except files named exactly `commands.ts` (rev 2: only `commands.ts` is exempt, not `commands.tsx`, matching T1's ESLint config). Unit-test files (`*.test.ts`, `*.test.tsx`, which includes the tester's `*.tester.test.ts`) are exempt too, because tests set up state directly (rev 3: this matches T1's ESLint config, which revision 2 did not mention). `src/clipboard/pipeline.ts` changes state only through the `CommandContext` that a command passes in. `src/prefs/storage.ts` only reads state and writes localStorage. The reviewer checks each PR for new action paths that bypass the registry (A12).
- **C. Keymap independence (A11).** Nothing under `packages/keymap/` imports from outside the package. It has no runtime `dependencies`, and it uses no React and no app types. `npm run check:keymap` must pass.
- **D. Tests.**
  - Unit tests sit next to the code (`*.test.ts`) or in `packages/keymap/test/`. The tester adds `*.tester.test.ts` beside them.
  - e2e specs live in `e2e/*.spec.ts`, and the tester adds `e2e/*.tester.spec.ts`.
  - Every behaviour in an acceptance criterion has an automated test, unless the criterion says "manual".
  - e2e tests use real `page.keyboard` and `page.mouse` input for the behaviour under test.
- **E. Browsers.** Every e2e criterion passes in the `firefox` and `chromium` projects in the sandbox (tester), and in `firefox` and `chrome` in CI. Firefox runs headed under Xvfb.
- **F. Merge.** A task merges only on a green `ci` job at the PR's exact head. T19 is docs-only and merges on review, because `paths-ignore` means no CI runs for it. The same holds for T23 (rev 2).
- **G. Project data.** Phase 1 needs no external data. Fixtures are small, synthetic and committed (for example the 50-room project in T18). Bulky generated output (Playwright reports, traces, perf logs) stays git-ignored. If it needs to be kept, it goes to `/Volumes/Samsung USB/hermes/data/solid/` (ignore `._*` files there) and is never committed.
- **H. fluid.** Do no work on the fluid repo. Reading its docs is fine (T23). If solid needs something from fluid, post an issue or comment on jwiens-agent/fluid.
- **I. Dependencies.** Runtime dependencies for the app are `react`, `react-dom` and `three` only. Dev tooling is fine. Install no system software on the owner's Mac.

---

## 5. Tasks: foundation

### T1 — Scaffold and CI

**Goal:** an empty app that builds, lints, tests and runs in both browsers on every PR, plus the empty `packages/keymap` package.

**Build:**
- Root: `package.json` (npm workspaces `["packages/*"]`, scripts from §3.7, `engines.node` `^22.22.2 || ^24.15.0 || >=26.0.0` (D20)), `.nvmrc` (24), `.gitignore` (`node_modules`, `dist`, `playwright-report`, `test-results`, `*.tsbuildinfo`), `tsconfig.json` (project references) + `tsconfig.app.json` + `tsconfig.node.json`, `vite.config.ts` (React plugin, alias `@solid/keymap` → `packages/keymap/src/index.ts`), `vitest.config.ts` (projects `app` and `keymap`), `eslint.config.js` (typescript-eslint recommended, react-hooks, rule B and rule C import restrictions), `.prettierrc`, `playwright.config.ts` (§3.7), `scripts/check-keymap-standalone.mjs`, `scripts/e2e-firefox.mjs` (xvfb wrapper).
- App: `index.html`, `src/main.tsx`, `src/App.tsx` with the layout regions:
  - toolbar (top), viewport (centre), Inspector (right), status bar (bottom);
  - combo panel (over the viewport, bottom-left) and a dialog host.
  - Each region is its own stub component: `src/ui/Toolbar.tsx`, `src/canvas/Viewport.tsx`, `src/ui/Inspector.tsx`, `src/ui/StatusBar.tsx`, `src/ui/ComboPanel.tsx`, `src/ui/DialogHost.tsx`.
  - `Viewport.tsx` creates a `WebGLRenderer` and clears to the background colour, so the smoke test can check WebGL.
- Package: `packages/keymap/package.json` (`name: @solid/keymap`, `type: module`, `exports` → `dist/index.js` + types, no `dependencies`, scripts `build`, `test`), `tsconfig.json`, `src/index.ts` (exports `VERSION`), `test/index.test.ts`, `README.md` (stub).
- `e2e/smoke.spec.ts`: the page loads with no console errors, a WebGL2 context exists, and a pixel in the viewport has the background colour. The test prints the WebGL renderer string.
- `.github/workflows/ci.yml` exactly as in §3.7.
- `README.md`: one paragraph on what solid is, plus how to install, run, test and run e2e (the owner guide comes in T19).

**Acceptance criteria:**
1. `ci.yml` matches every bullet in §3.7: the trigger is `pull_request` only, plus `paths-ignore`, `concurrency`, a single `ci` job on `ubuntu-latest`, `timeout-minutes: 15`, the npm cache and the Playwright cache. The reviewer checks it line by line (R1.3).
2. The T1 PR's CI run is green at its exact head. The log shows typecheck, lint, unit tests (both projects), the build, `check:keymap`, Firefox e2e and Chrome e2e. Both e2e steps print a WebGL renderer string. The PR body states the job time and the Firefox and Chrome versions.
3. `npm run build -w @solid/keymap && npm test -w @solid/keymap` works on its own. `npm run check:keymap` passes. Adding `import '../../../src/App'` to a keymap file makes `npm run lint` fail, and the PR shows this once (A11).
4. In the sandbox, `npm run e2e:firefox` and `npm run e2e:chromium` pass with the recipe in §3.7.
5. `npm run dev` serves the app. The page shows the layout regions and a cleared WebGL canvas.
6. The versions chosen (vite, react, three, typescript, eslint, vitest, Playwright) are listed in the PR (D19).

**Files:** everything listed under Build. **Depends on:** —.

### T2 — Command API: registry, app store, undo history, modes

**Goal:** the single command path (R2) that every later task uses.

**Build:** as in §3.2.
- `src/core/command.ts` (types, including `keyContext` and `modes`), `registry.ts` (with the mode guard, D23), `state.ts` (AppState with `project.settings`, `mode`, `clipboard`, `prefs`, and the built-in defaults from §3.5 and §3.9), `store.ts` (immutable store: `initStore(initial)`, `getState`, `subscribe`, `useAppState(selector)` via `useSyncExternalStore`; its write functions are internal to `src/core`), `history.ts` (model snapshots, 500-step cap, `canUndo`/`canRedo`, `clear()`), `context.ts` (builds `CommandContext` with `transact`, `setSelection`, `setTool`, `setMode`, `setProjectSettings`, `setPrefs`, `setClipboard`, and a `UiPort` that later tasks implement).
- `src/core/registerAll.ts` (the `import.meta.glob` loader).
- `src/model/types.ts`: the types from §3.5, types only, including rev 2's `Vec3`, `Site` and the `Model` fields `northAngle` and `site`. `src/clipboard/types.ts`: the types from §3.10, types only.
- Rev 2: `src/core/state.ts` holds the empty model `{ rooms: [], northAngle: 0, site: { name: null, latitude: null, longitude: null, timeZone: null, elevation: null } }` as the built-in initial model, and `DialogId` includes `'project'` (§3.2).
- `src/features/edit/commands.ts`: `edit.undo` and `edit.redo` with their default keys.
- `src/testing/hook.ts`: `window.__solid` with `run`, `state`, `commands`, `log`.

**Acceptance criteria:**
1. Unit tests show: registering a duplicate id throws; `list()` returns every command with id, name, description, category and key context (R2.1, R2.4); `run` on an unknown id or a disabled command returns `ran: false` with a reason; bad args return `bad-args`; `onRun` reports the id, args and source.
2. Undo/redo unit tests (R2.3), using a test-only command that changes the model:
   - each `transact` is one step;
   - undo then redo restores the exact same model object and the selection;
   - a new transact after undo clears redo;
   - a no-op transact adds no step;
   - the cap drops the oldest step;
   - `clear()` empties both stacks.
3. A unit test runs every registered command with no arguments against the initial state, and none of them throws (no-argument rule).
4. Lint fails if `src/ui/` imports `src/core/store.ts`'s write functions (rule B). The PR shows this once.
5. e2e: `window.__solid.commands()` lists `edit.undo` and `edit.redo` in both browsers.
6. Mode guard unit tests (D23), with test-only commands: in `pastePreview` mode a default command returns `ran: false, reason: 'mode'` and `isEnabled` is false; a command with `modes: ['idle', 'pastePreview']` runs in both; `setMode` adds no undo step.
7. Unit: `setProjectSettings({ units: 'SI' })` changes `project.settings.units` and `prefs.units` together and adds no undo step. `setPrefs` changes only `prefs`. `setClipboard` adds no undo step (D24, D13).
8. Unit (rev 2): the initial model is the empty model of §3.5. A test-only command that changes only `northAngle` through `transact` is one undo step, and undo restores 0 (D31).

**Files:** `src/core/**`, `src/model/types.ts`, `src/clipboard/types.ts`, `src/features/edit/commands.ts`, `src/testing/hook.ts`, `src/main.tsx` (install the hook and registerAll, `initStore` with the built-in defaults), `e2e/commands.spec.ts`. **Depends on:** T1. **Parallel with:** T3.

### T3 — keymap: chords, sequences, binding table, contexts, conflicts

**Goal:** the data layer of the shortcut system.

**Build:** `packages/keymap/src/chord.ts`, `sequence.ts`, `keymap.ts`, `conflicts.ts` (with `browserReserved`), exported from `index.ts`, as in §3.3, including binding contexts (D22).

**Acceptance criteria:**
1. `chordFromEvent` unit tests:
   - `{code:'KeyS', key:'ß', altKey:true}` gives `Alt+s`;
   - `{code:'KeyZ', key:'Z', ctrlKey:true, shiftKey:true}` gives `Ctrl+Shift+z`;
   - `Digit1` and `Numpad1` give `1`;
   - bare `Shift`/`Control`/`Alt`/`Meta` presses give `null`;
   - named keys keep their names (D6).
2. `classify` accepts each example in §3.3 under its kind and rejects:
   - a combo with a modifier inside;
   - a modifier chord on a punctuation key;
   - an empty sequence;
   - Shift alone (R3.2, R3.3).
3. `parseSequence(formatSequence(s))` round-trips for every valid kind. Parsing is case-insensitive for modifiers and letters, and the formatted output is canonical (`Ctrl+Alt+Shift+Meta+key`).
4. `BindingTable`:
   - `set`, `reset(one)` and `reset()` work;
   - `overrides()` holds only the differences;
   - `[]` unbinds a command;
   - a default added after the overrides were saved still applies (R3.1, R3.6, R3.7);
   - `set` keeps the command's context from its defaults, and `commandsFor(keys, context)` filters by context (D22).
5. `findConflicts` reports the same keys on two commands in the same context, and does not report a prefix (`s` and `s r`), one command bound twice to the same keys, or the same keys in two different contexts (`ArrowLeft` in `global` and in `pastePreview`) (A9, D22).
6. The keymap package has no import from outside itself, and `npm test -w @solid/keymap` passes on its own (A11).

**Files:** `packages/keymap/src/{chord,sequence,keymap,conflicts,index}.ts`, `packages/keymap/test/{chord,sequence,keymap,conflicts}.test.ts`. **Depends on:** T1. **Parallel with:** T2.

### T4 — keymap: combo matcher with active contexts (rev 3: command → context map)

**Goal:** R3.3 as a pure state machine, with the active contexts of D22. Rev 3: the binding table learns each command's context from a map, so a command with no defaults keeps its context (R3.9, D34).

**Build:** `packages/keymap/src/matcher.ts` as in §3.3, rules 1–5, with `opts.contexts`.
- Rev 3 (D34): the third `BindingTable` constructor argument, `opts.contexts` (a command → context map), in `packages/keymap/src/keymap.ts`, with the rules of §3.3 "Where a command's context comes from". Export the type `BindingTableOptions` from `index.ts`. Nothing else in `keymap.ts` changes, and T3's tests pass unchanged.

**Acceptance criteria:** one unit test per rule (A8, A12), with bindings `Ctrl+z`, `s r`, `s`, `g s`, `b`, `ArrowUp`, `Shift+ArrowUp`, `Escape` (all `global`):
1. `Ctrl+z` runs at once. `ArrowUp` and `Shift+ArrowUp` run at once.
2. `b` runs at once (unique, complete). `s` then `r` runs `s r` when the second key is typed.
3. `s` alone is pending, with `complete = s` and candidates `[s, s r]`. Enter runs `s`. Typing `r` instead runs `s r`.
4. `g` is pending. Enter gives `end: enter-no-match` and nothing runs.
5. `s` then `x` gives `end: no-match`. `q` (bound to nothing) gives `end: no-match`.
6. `g`, then Backspace, then `s` runs `g s`. `g`, then Backspace gives `emptied`.
7. `g` then Escape gives `cancelled`, and the `Escape` binding does not run. Escape with nothing pending runs the `Escape` binding.
8. `g` then ArrowUp, or `g` then `Ctrl+z`, gives `end: no-match`, and nothing runs.
9. Repeated keydowns and bare modifiers do not change a pending combo. There is no timeout: a fake clock advanced by 1 hour leaves the combo pending.
10. Arrows, Esc, Delete, Backspace, Enter, Tab, Space and F1 never start combo mode.
11. Bindings changed between keys are honoured (`getBindings` is called on each feed).
12. Contexts (D22), adding `ArrowUp`, `Escape`, `Enter` and `Tab` bound in context `preview`:
    - with the default contexts (`['global']`), `ArrowUp` runs the global binding and `Tab` gives `none`;
    - with `['preview']`, `ArrowUp`, `Escape`, `Enter` and `Tab` run the preview bindings, and `Ctrl+z` and `b` do not run anything;
    - with `['preview', 'global']`, `ArrowUp` runs the preview binding and `Ctrl+z` runs the global one;
    - the active contexts are read on each feed, so a change between keys is honoured.
13. Rev 3, command → context map (R3.9, D34), unit tests in `packages/keymap/test/keymap.contexts.test.ts`. Use global defaults `nudge.left` = `ArrowLeft` and `edit.undo` = `Ctrl+z`, a command `preview.side` with the default `Tab` in context `preview`, and a command `preview.extra` with **no** defaults. Build the table with `opts.contexts` `{ 'preview.side': 'preview', 'preview.extra': 'preview' }`:
    - `set('preview.extra', [ArrowLeft])`: `all()` lists it with context `preview`. `findConflicts(all())` is empty, because `nudge.left` has `ArrowLeft` in `global`. A matcher over the table runs `nudge.left` for ArrowLeft with `['global']`, and `preview.extra` with `['preview', 'global']`;
    - `set('preview.extra', [Tab])` gives one conflict, `{ keys: Tab, context: 'preview', commands: ['preview.side', 'preview.extra'] }` (the order of `commands` is not asserted);
    - stored overrides `{ 'preview.extra': ['ArrowLeft'] }` passed to the constructor load in `preview`. So does a table rebuilt from `overrides()` after a `set`;
    - `reset('preview.extra')` and `reset()` leave it unbound and still in `preview`; binding it again uses `preview`;
    - a default binding whose context differs from the map (`preview.side` mapped to `other`) makes the constructor throw, naming the command and both contexts. A map entry that is an empty string or not a string throws too;
    - a command in neither the defaults nor the map is `global`, as in T3. Without `opts`, every T3 test passes unchanged.

**Files:** `packages/keymap/src/matcher.ts`, `packages/keymap/src/index.ts`, `packages/keymap/test/matcher.test.ts`, rev 3: `packages/keymap/src/keymap.ts` (the context map only) and `packages/keymap/test/keymap.contexts.test.ts`. **Depends on:** T3. **Parallel with:** T6.

### T20 — keymap: mouse gesture bindings

**Goal:** the reusable gesture-binding model of §3.9 (R4.4, D21), in the package and with its own tests. No app code.

**Build:** `packages/keymap/src/gesture.ts` exactly as in §3.9, exported from `index.ts`. It shares no state with the keyboard modules. It may reuse the package's internal modifier-parsing helper, and it imports nothing from outside the package. Extend `scripts/check-keymap-standalone.mjs` step 3 with `parseGestureChord('Shift+Middle')`.

**Acceptance criteria** (unit tests in `packages/keymap/test/gesture.test.ts`):
1. `formatGestureChord(parseGestureChord(s))` round-trips all 48 chords (3 buttons × 16 modifier sets). Output is canonical (`Ctrl+Alt+Shift+Meta+Button`), and parsing is case-insensitive. Parsing rejects an unknown button, a missing button, two buttons, a repeated modifier and an empty string, each with a clear message.
2. `gestureChordFromEvent` maps `button` 0, 1 and 2 to left, middle and right with all four modifier flags, and returns `null` for buttons 3 and 4.
3. `GestureTable` with gestures `pan`, `orbit`, `zoom`, defaults `Middle`, `Shift+Middle`, `Ctrl+Middle` and `isReserved: plainButtons('left', 'right')`:
   - `gestureFor` finds the gesture of each default chord, and returns `null` for an unbound chord;
   - `set`, `reset(one)` and `reset()` work; `overrides()` holds only the differences; `[]` unbinds; a default added after the overrides were made still applies;
   - `check` and `set` refuse plain `Left` and plain `Right` (`reserved`) and an unknown gesture, and accept `Middle`, `Shift+Left`, `Alt+Right` and `Ctrl+Alt+Shift+Meta+Left`;
   - without `isReserved`, nothing is reserved (the package has no app policy built in).
4. `findGestureConflicts` reports one chord on two gestures, and does not report one gesture bound twice to the same chord.
5. `parseGestureOverrides` accepts valid overrides and rejects a non-object, an unknown gesture, a non-string chord and an invalid chord, each with a clear message.
6. `npm run check:keymap` passes with the extended step. `packages/keymap/package.json` still has no `dependencies`, and no file in the package imports from outside it (A11, owner decision Q7). The existing keyboard tests are unchanged and pass.

**Files:** `packages/keymap/src/{gesture,index}.ts`, `packages/keymap/test/gesture.test.ts`, `scripts/check-keymap-standalone.mjs`. **Depends on:** T4 (both touch `index.ts`). **Parallel with:** T6 or T7.

### T5 — keymap: DOM adapter, recorder, storage, README and API docs

**Goal:** finish the package so another project can use it alone (R1.2, R3.5, R3.7, A11).

**Build:** `dom.ts`, `recorder.ts`, `storage.ts` as in §3.3.
- `packages/keymap/README.md`:
  - what it is and how to install it (`npm pack` or a git dependency; not published to npm yet, owner decision Q7);
  - a 20-line framework-free usage example;
  - the rules of the three shortcut kinds and of combo mode;
  - binding contexts and how to make a modal context active (D22). Rev 3: the `contexts` option of `BindingTable` (`BindingTableOptions`), with a short example of a command that has no default shortcut but belongs to a modal context, and the rule that one shortcut may be bound in several contexts while the same keys twice in one context are a conflict (R3.9, D34);
  - mouse gesture bindings: the chord format, `GestureTable`, reserved chords and conflicts, with a 10-line example (§3.9);
  - the JSON formats;
  - an **API reference** with one heading per public export.
- `packages/keymap/examples/vanilla.html`: plain HTML and JS that uses the built package. It is not part of the app.

**Acceptance criteria:**
1. DOM adapter unit tests (jsdom):
   - a keydown in an `input`, `textarea`, `select` or `contenteditable` runs nothing;
   - Esc in an input blurs it and runs nothing else;
   - checkboxes and buttons do not count as editable;
   - `enabled() === false` blocks everything;
   - matched keys are `defaultPrevented`, and unmatched keys (`none`) are not;
   - `isComposing` events are ignored;
   - the detach function removes the listener (R3.5).
2. Recorder tests: `Ctrl+Shift+z` completes at once; `s`, `r`, Enter completes `s r`; Backspace edits; Esc cancels; `ArrowUp` completes at once.
3. Storage tests: serialize then parse round-trips. Parse rejects a wrong `format`, an unknown `version`, a non-string sequence and an invalid sequence, each with a clear message. The localStorage store works against jsdom's storage (R3.7).
4. A unit test imports `*` from `src/index.ts` and checks that every runtime export name, including the gesture exports from T20, appears as a heading in `README.md`. Rev 3: the reviewer checks that the `BindingTable` entry documents `opts.contexts` (D34).
5. `npm run check:keymap` passes. `packages/keymap/package.json` has no `dependencies` (A11, owner decision Q7).
6. Manual, by the tester: `examples/vanilla.html` served from `packages/keymap/` with the built `dist/` runs a combo in Firefox and Chromium. The tester records this in TEST_REPORT.md.

**Files:** `packages/keymap/src/{dom,recorder,storage,index}.ts`, `packages/keymap/test/{dom,recorder,storage,readme}.test.ts`, `packages/keymap/README.md`, `packages/keymap/examples/**`. **Depends on:** T20. **Parallel with:** T7 or T21.

### T6 — Model: rooms, surfaces, partners, boundary conditions, units (rev 2)

**Goal:** the pure model behind R5.2–R5.4, R5.13 and R6.1: every surface as a polygon with an outward normal, its boundary condition, its partners and overlaps, and its type, all derived from the rooms (§3.13).

**Build:** `src/model/room.ts` (`createRoom`, `faceBounds(room, face)`, `faceNormal`, `roomBounds`, `modelBounds`), `geometry.ts` (EPS, rounding, interval overlap, `rectPolygon` with the §3.13 vertex table, Newell normal), `surfaces.ts` (`deriveSurfaces`, `surfaceId`, memoized on `model.rooms`; it replaces revision 1's `typing.ts`), `invariants.ts` (`checkSurfaceInvariants`), `units.ts` (format and parse, §3.5, plus `formatArea`), and a test-only helper `src/model/testFixtures.ts` with `box()` and the §3.13 fixtures.

**Acceptance criteria** (unit tests):
1. One room: floor, roof and four external walls (A1). Rev 2: the floor is `ground` and the rest `outdoors` (fixture S1).
2. Two rooms sharing a full wall: both walls are internal. The same with a partial overlap: still internal (R5.4). Rooms touching only at a corner edge, or walls in the same plane facing the same way: external (A2). (Fixtures F1, P1, C1, C3.)
3. A room stacked on top with an overlapping footprint: the lower top becomes a ceiling and the upper bottom stays a floor. A 1 cm gap leaves a roof (A2). (Fixtures ST1, ST4.)
4. An override wins over the automatic type, is reported as `overridden`, and stays on that face key after the room changes size. Removing it brings back the automatic type (R5.3, A3 model part). Rev 2: an override never changes `boundary` or `partners`.
5. Units: formatting and parsing each listed form, round-trips at 1/16" and 1 mm, and rejection of bad input with a message (R6.1). `formatArea` in ft² and m².
6. Rev 2, vertex order (R5.13, V2): for every face of a room with non-zero origin and unequal width, depth and height, the vertices equal the §3.13 table, lie in the face's plane, and their Newell normal equals `normal` and points away from the room's centre. S1's south wall equals the I/O Reference example.
7. Rev 2, partners and overlaps (R5.13): every expectation in the §3.13 fixture table holds: **full** (F1), **partial** in plan and in height (P1, P2), **corner-only** and tolerance (C1, C2, C3), **three in a row** and two partners on one wall (R3, T2), and **stacked** rooms for floor/ceiling partners: full, partial, one over two, gap, raised and below grade (ST1–ST4). The test compares the overlap vertices exactly where the table lists them, and areas and `full` flags everywhere.
8. Rev 2: `checkSurfaceInvariants` returns `[]` for every fixture. Hand-broken sets (a partner link removed on one side, an overlap with its vertex order not reversed, a wrong boundary condition, a flipped normal) each give a violation naming the surface.
9. Rev 2: `deriveSurfaces` returns the same object for the same `rooms` array, and a model that differs only in `northAngle` or `site` but shares the `rooms` array gets the same object too.
10. Deriving surfaces for 50 rooms (5 × 5 × 2 storeys, all adjacent) takes under 2 ms in Vitest (logged, not asserted strictly: CI machines vary; it fails only above 50 ms).

**Files:** `src/model/{room,geometry,surfaces,invariants,units,testFixtures}.ts` and their `*.test.ts`. **Depends on:** T2 (`types.ts`). **Parallel with:** T4 or T20.

### T7 — Model: edit operations, site operations, surfaces correct through every operation (rev 2)

**Goal:** the pure operations behind R5.6–R5.10 and R6.4, and the proof that surfaces, partners and overlaps stay correct through every operation and through undo and redo (R5.13, A13.1).

**Build:** `src/model/ops.ts`: `pushFace` (partner set from `deriveSurfaces`, D29; clamp; snapping helper), `moveRooms`, `duplicateRooms`, `deleteRooms`, `setRoomProps` (name, base, height, width, depth, with the same clamp), `setTypeOverride` / `clearTypeOverride`, `addRoom`, and rev 2's `setSiteSettings`. `src/model/site.ts` (rev 2): `normalizeNorthAngle`, `validateSite` and the ranges of §3.14.

**Acceptance criteria** (unit tests):
1. Pushing a wall out by 1 step grows the room by 1 step. Pulling it in shrinks it. Top and bottom change the height or the base (R5.6, R5.7).
2. A shared wall between A and B: pushing A's wall moves B's wall too, so they stay adjacent and internal. With three rooms in a row along the same plane, all of them move together (R5.8, D10).
3. Clamp: pulling a wall past the opposite wall leaves a width of exactly one grid step. A shared move that would collapse the neighbour is clamped for both (R5.9).
4. Snapping: `snapValue` is absolute on the grid when snap is on, and the identity when off.
5. `duplicateRooms` gives new ids, `" copy"` names, kept overrides and the offset in x, y and z (z shifts the base). A zero offset gives rooms at exactly the same coordinates. `moveRooms` changes x and y only.
6. Every op returns the same `Model` object when nothing changed (so `transact` adds no step), and never mutates its input (frozen inputs in the tests).
7. Rev 2, scripted cases on the §3.13 fixtures (R5.13, A13.1):
   - F1, `moveRooms([B], {x: 1})`: A:east and B:west lose their partners and become external and `outdoors`;
   - P1, `pushFace(A, north, +1)`: A:east's overlap with B:west grows from y 1–3 to y 1–4 (area 9), on both sides;
   - F1, pushing A:east by +1 moves B:west too, and the partner link stays full with the new geometry;
   - R3, `deleteRooms([B])`: A:east and C:west become `outdoors`;
   - F1, `duplicateRooms([B], {x: 4})`: B:east partners the copy's west wall;
   - ST1, `setRoomProps(U, {base: 3.5})`: A:top becomes a roof and U:bottom `outdoors`; `setRoomProps(A, {base: 1})` makes A:bottom `outdoors`;
   - a wall overridden to internal with no partner moves alone when pushed; a wall overridden to external that has a partner still moves its partner (D29).
8. Rev 2, random sequences (R5.13): with a seeded PRNG written in the test (no new dependency), 200 sequences of 20 operations drawn from `addRoom`, `pushFace`, `moveRooms`, `duplicateRooms`, `deleteRooms` and `setRoomProps` on a 1 m grid, starting from R3 and ST1. After every operation, `checkSurfaceInvariants` returns `[]`, and `deriveSurfaces(m)` deep-equals `deriveSurfaces(structuredClone(m))` (a fresh computation without the memo). A failure prints the seed and the operation list.
9. Rev 2, undo and redo (R5.13 "undo and redo restore them"): the same kind of sequences run as test-only commands through T2's registry and history. After each undo, the derived set deep-equals the one recorded before that operation; after each redo, the one recorded after it.
10. Rev 2, site (R6.4, §3.14): `normalizeNorthAngle` maps −30 → 330, 360 → 0 and 400 → 40. `validateSite` accepts nulls and the range ends (−90, 90, −180, 180, −12, 14, −300 m), and rejects latitude 90.5, longitude −181, time zone 14.5, elevation 8900 m, a non-string name, a 101-character name and `NaN`, each with a message naming the field and its range. `setSiteSettings` with unchanged values returns the same model, and otherwise keeps the same `rooms` array.

**Files:** `src/model/ops.ts`, `src/model/site.ts`, `src/model/ops.test.ts`, `src/model/ops.surfaces.test.ts`, `src/model/site.test.ts`. **Depends on:** T6. **Parallel with:** T20 or T5.

### T21 — User preferences store, grid and units commands

**Goal:** the user-preferences store of §3.11 (R6.3, D14, D24) with the gesture policy of §3.9 (R4.4), and the commands that change units, grid and snap. No dialog UI (T10 builds it).

**Build:**
- `src/prefs/schema.ts`: the `solid-prefs` v1 format, built-in defaults, `parsePrefs` and `serializePrefs` (§3.11).
- `src/prefs/gestures.ts`: `GESTURES = ['pan', 'orbit', 'zoom']`, the defaults table of §3.9, `isReserved = plainButtons('left', 'right')`, and `gestureTable(prefs)` (memoized on the prefs object), all on top of T20's `GestureTable`.
- `src/prefs/storage.ts`: load `solid.prefs.v1` at startup (reporting any parse problem once), and save whenever `state.prefs` changes. It never reads or writes `solid.keymap.v1`.
- `src/prefs/project.ts`: `settingsFromPrefs(prefs): ProjectSettings`, used at startup and by `file.new` (T17).
- `src/features/prefs/commands.ts`: `prefs.open` (`o p`; opens the dialog, a stub until T10), `prefs.apply`, `prefs.setGestures`, `prefs.resetGestures`. `prefs.setGestures` and `prefs.apply` return `bad-args` with a message for a reserved chord, an unknown gesture or a conflict.
- `src/features/grid/commands.ts`: `grid.setSize { size }` (without arguments: opens Preferences with the grid field focused), `grid.toggleSnap` (`g s`).
- `src/features/units/commands.ts`: `units.toggle` (`u t`), `units.setIP`, `units.setSI`, with toolbar entries. All of these go through `ctx.setProjectSettings`.
- `src/main.tsx`: load the preferences, build the initial state with `project.settings = settingsFromPrefs(prefs)`, and start the save subscriber.

**Acceptance criteria:**
1. Unit: `serializePrefs` → `parsePrefs` round-trips. A missing field takes its default. An invalid field (grid size ≤ 0 or not finite, unknown units, non-boolean snap, reserved or invalid gesture chord, unknown gesture) takes its default with a message. A wrong `format`, a `version` above 1 or bad JSON gives all defaults with a message. Nothing throws.
2. Unit: `units.toggle`, `units.setSI`, `grid.setSize { size: 0.5 }` and `grid.toggleSnap` change `project.settings` and `prefs` together, and add no undo step (D24). `grid.setSize` refuses 0, a negative size and `NaN` with `bad-args`.
3. Unit: `prefs.setGestures` refuses plain `Left` and plain `Right` (the message cites R4.4) and a chord already bound to another gesture, and accepts `Alt+Right`, `Ctrl+Shift+Left` and `Middle` (after pan is moved off it). `prefs.resetGestures` restores the defaults. None of these touch `project.settings`.
4. Unit: with stored prefs `{ units: 'SI', gridSize: 0.5, snap: false }`, the initial state's `project.settings` equals them. With nothing stored, it equals the built-in defaults (IP, 0.3048 m, snap on).
5. e2e (both browsers): `__solid.run('units.toggle')` and `__solid.run('grid.toggleSnap')`, then a reload: the new project starts in SI with snap off, and `localStorage['solid.prefs.v1']` holds them. A value written to `solid.keymap.v1` survives untouched, and clearing it does not change the preferences (A13 part, D14). (The keyboard does not exist until T8, so this task drives the commands through the hook. T8 checks `u t` and `g s` from the keyboard.)
6. e2e: a corrupt `solid.prefs.v1` (set through `page.addInitScript`) still starts the app with the defaults, and the problem is reported once through `ui.notify` (the status bar shows it from T8 on).

**Files:** `src/prefs/**` (+ tests), `src/features/{prefs,grid,units}/commands.ts`, `src/main.tsx`, `e2e/prefs.spec.ts`. **Depends on:** T2, T20. **Parallel with:** T5.

### T8 — App shell and keyboard wiring (rev 3: context map from the registry)

**Goal:** keys and toolbar both drive the registry, the combo panel is visible, and bindings persist (R2.2, R3.4, R3.5, R3.7, R3.8). Rev 3: every command's context reaches the binding table from the registry, even without defaults (R3.9, D34).

**Build:**
- `src/keyboard/dispatcher.ts`: builds the `BindingTable` from every command's `defaultKeys` and `keyContext` plus the stored overrides (through `bindings.ts`, below), attaches `attachKeymap(window, …)`, and runs matches with `source: 'keyboard'`. It passes `contexts: () => state.mode.kind === 'idle' ? ['global'] : [state.mode.kind, 'global']` to the matcher, so a modal mode's bindings win over global ones (D22). It is paused while `state.dialog` is set. It also shows "not available" for disabled commands, and "Finish or cancel the paste first" for `reason: 'mode'`.
- `src/keyboard/bindings.ts`: a small store holding the current `BindingTable`, with `apply(overrides)`, `export()`, `import(json)` and `resetAll()`, saved to `solid.keymap.v1`. The shortcut manager (T16) uses it. Rev 3 (D34): one function, `tableInputs(commands = registry.list())`, returns `{ defaults, contexts }`. `contexts` has one entry per registered command, `keyContext ?? 'global'`, built with `Object.fromEntries`. `defaults` holds each `defaultKeys` entry parsed, with the same context. Every table the app builds comes from it: `new BindingTable(defaults, overrides, { contexts })`. That covers the startup table, the table after `apply`, `import` and `resetAll`, and `createDraft()`, which returns a fresh table with the current overrides for the manager's draft (T16). `createDraft()` reads `registry.list()` each time it is called, so it sees commands registered later (for example by a test).
- `src/ui/Toolbar.tsx`: rendered from `registry.list()` entries that have `toolbar`. The tooltip shows the name and the current shortcut(s), and disabled commands are greyed out. Each button calls `registry.run(id, undefined, 'toolbar')`.
- `src/ui/StatusBar.tsx`: the last command and its result, messages (including `ui.notify`), units, and snap state.
- `src/ui/ComboPanel.tsx`: while a combo is pending, shows the keys typed so far and each candidate's keys and command name. A complete match shows "Enter → <name>". It uses `aria-live="polite"`.
- A defaults test: the default set across all commands has no conflicts within any context and contains every R3.8 row from §3.4.
- `src/features/tool/commands.ts`: `tool.select`.
- `src/features/keymap/commands.ts`: `keymap.openManager` (opens an empty dialog stub until T16).
- `src/ui/DialogHost.tsx`: renders the dialog named by `state.dialog` as a modal (`<dialog>`), where Esc closes it. It imports two stubs that T8 creates, `src/ui/PreferencesDialog.tsx` and `src/ui/shortcuts/ShortcutManager.tsx`, so T10 and T16 each fill in only their own file.
- `src/main.tsx`: start the dispatcher.

**Acceptance criteria:**
1. e2e (both browsers): pressing Ctrl+Z, and clicking the Undo toolbar button, each log one `edit.undo` run in `__solid.log()`, with sources `keyboard` and `toolbar` (R2.2, A6 groundwork).
2. e2e: with a test-only binding set through `__solid`, typing `k` shows the combo panel with the candidates and names. Esc hides it, and Backspace removes a key (R3.4, A8).
3. e2e: typing letters in a text field (the Inspector stub gets one text input for this test) runs nothing and starts no combo. Esc leaves the field (R3.5).
4. e2e: after `bindings.apply` (through `__solid`) and a page reload, the new binding works and the old one does not (R3.7, A7 groundwork).
5. Unit: the defaults test above. The dispatcher pauses while `state.dialog` is set. A disabled command's shortcut is consumed and reports "not available".
6. Unit (D22, D23): with test-only commands bound to `ArrowUp` in `global` and in a test context, and `state.mode` set to that context, `ArrowUp` runs only the context's command. A global shortcut whose command does not allow the mode is consumed and reports "Finish or cancel the paste first". A global command that allows the mode runs. Back in `idle`, `ArrowUp` runs the global command.
7. e2e: `u t` and `g s` from the keyboard switch the units and snap shown in the status bar (T21's commands, R3.8 defaults).
8. Unit, rev 3 (R3.9, D34): register a test-only command `test.previewOnly` with `keyContext: 'pastePreview'`, `modes: ['pastePreview']` and **no** `defaultKeys`, and a global test-only command bound to `Alt+j` by default:
   - `tableInputs()` maps `test.previewOnly` to `pastePreview` and every registered command without `keyContext` to `global`;
   - after `bindings.apply({ 'test.previewOnly': ['Alt+j'] })`, `bindings` holds `Alt+j` for it in `pastePreview`, and the default set plus this binding has no conflict;
   - through the dispatcher, `Alt+j` runs the global command in `idle` and `test.previewOnly` with `state.mode` set to `pastePreview`;
   - a fresh `bindings` store loaded from what was saved in `solid.keymap.v1` (jsdom storage), and a store after `import` of the exported JSON, both keep `test.previewOnly` in `pastePreview`;
   - `createDraft()` returns a table with the same bindings and contexts as the current one, and changing the draft does not change the current table.

**Files:** `src/keyboard/**`, `src/ui/{Toolbar,StatusBar,ComboPanel,DialogHost}.tsx` (+ CSS modules), `src/ui/PreferencesDialog.tsx` and `src/ui/shortcuts/ShortcutManager.tsx` (stubs only), `src/features/tool/commands.ts`, `src/features/keymap/commands.ts`, `src/ui/Inspector.tsx` (the test input only), `src/main.tsx`, `e2e/keyboard.spec.ts`. **Depends on:** T2, T5, T21. **Parallel with:** T9.

---

## 6. Tasks: canvas, rooms and editing

### T9 — Canvas: renderer, grid, camera navigation with gesture bindings

**Goal:** a navigable 3D canvas (R4.1, R4.3, R4.4, R4.5 with an empty model).

**Build:**
- `src/canvas/{renderer,grid,camera,pointer}.ts`. `pointer.ts` tracks the cursor's grid point for paste at cursor and draw box. `camera.ts` does pan, orbit, drag zoom and wheel zoom (§3.6).
- `src/canvas/Viewport.tsx`: mounts the renderer and routes pointer and wheel events. On `pointerdown` it asks `gestureTable(state.prefs).gestureFor(gestureChordFromEvent(e))` (T20, T21). A bound gesture goes to the camera, with the 4 px click-versus-drag rule for left-button gestures. Anything else goes to the active tool. It suppresses `contextmenu` and middle-button `mousedown` defaults on the canvas. The tool interface is `src/canvas/tools/types.ts`, and an empty `select` tool is registered.
- Extend `src/testing/hook.ts` with `camera()`.
- `src/features/view/commands.ts`: `view.home`, `view.zoomExtents`, with `modes: ['idle', 'pastePreview']` (D23).

**Acceptance criteria:**
1. e2e (both browsers), default bindings:
   - middle-drag pans: the target moves and the view direction is unchanged;
   - Shift+middle-drag orbits: the view direction changes and the distance to the pivot is unchanged;
   - Ctrl+middle-drag zooms: the distance changes and the view direction does not;
   - the wheel zooms: the distance changes (A10, R4.3).
2. With an empty model, the orbit pivot is the origin (R4.5). Unit: the pivot is the selection's bbox centre, else the model's, else the origin. It is tested with a stubbed selection, because selection arrives in T12.
3. e2e (both browsers), rebinding through `__solid.run('prefs.setGestures', …)`: orbit = `Alt+Right`, pan = `Shift+Left`, zoom = `Ctrl+Alt+Middle`. Then Alt+right-drag orbits and no context menu opens, Shift+left-drag pans, Ctrl+Alt+middle-drag zooms, and plain middle-drag and Shift+middle-drag do nothing. After a reload the new bindings still work (R4.4, A10).
4. e2e: with pan bound to `Shift+Left`, a Shift+left click without movement does not move the camera and reaches the tool as a click (checked through a tool-event counter on the hook, since selection arrives in T12).
5. The grid draws at the project's grid size. `snapPoint` respects `snap` (unit) (R4.1).
6. Render-on-demand: no frames render while idle (a unit or e2e counter).

**Files:** `src/canvas/{renderer,grid,camera,pointer}.ts`, `src/canvas/Viewport.tsx`, `src/canvas/tools/{types,select}.ts`, `src/features/view/commands.ts`, `src/testing/hook.ts`, `e2e/navigation.spec.ts`, and unit tests. **Depends on:** T2, T21. **Parallel with:** T8.

### T10 — Orbit cube, view commands, Preferences dialog

**Goal:** R4.2, and the Preferences dialog for units, grid size, snap (R4.1, R6.3) and mouse gestures (R4.4).

**Build:**
- `src/canvas/orbitCube.ts` (§3.6) and view animation in `camera.ts`.
- `src/features/view/commands.ts`: `view.setOrientation { direction }`, `view.top|bottom|front|back|left|right|home`, `view.orbitToSelection` (frames the pivot box), all with `modes: ['idle', 'pastePreview']`. Its no-argument behaviour on an empty model frames the origin.
- `src/ui/PreferencesDialog.tsx` (+ `src/ui/prefs/GestureEditor.tsx`), opened by `prefs.open` (`o p`). It works on a **draft**:
  - **Units, grid and snap:** a units switch, a unit-aware grid-size input with validation messages, and a snap checkbox. A note says "These apply to this project and are remembered for new projects" (R6.3).
  - **Mouse gestures:** one row each for Pan, Orbit and Zoom, with chord chips (`Shift+Middle`) that can be removed, and "Add" that opens a capture area: the user holds modifiers and presses a mouse button inside it (`gestureChordFromEvent`; the area suppresses the context menu). Plain left and plain right are refused there with the message "Plain left and right clicks are reserved for selecting" (R4.4). A conflict (one chord on two gestures) shows on both rows and disables Save. A gesture with no chord shows the note of §3.9. "Reset gestures" restores the defaults. A line says "The mouse wheel always zooms". There is no gesture entry in the shortcut manager.
  - **Save** runs `prefs.apply` once with the whole draft. **Cancel** and Esc discard it.

**Acceptance criteria:**
1. e2e: clicking the cube's Top face makes the camera look straight down, with north (+y) up on the screen. A corner click gives an isometric direction. An edge click gives a 45° direction. Each runs `view.setOrientation` (A10).
2. e2e: the cube turns with the main camera after an orbit (its rotation matches within 1°).
3. e2e: changing the grid size in Preferences changes the grid spacing and the snap step. Turning snapping off allows off-grid values (R4.1). After a reload, the new project has the new grid size and snap (R6.3, A13).
4. e2e (both browsers), real mouse input in the capture area: rebind Orbit to Alt+right, Save, reload. Alt+right-drag orbits, and Shift+middle-drag no longer does (R4.4, A10).
5. e2e: capturing a plain left click or a plain right click shows the refusal and adds no chip (A10). Capturing Shift+middle for Pan (Orbit's default) shows the conflict on both rows and disables Save. Removing one chip enables Save (R4.4).
6. e2e: Cancel after edits leaves `state.prefs` and `project.settings` unchanged.
7. The `v t`, `v h`, `f` and `o p` defaults work from the keyboard (e2e).

**Files:** `src/canvas/{orbitCube,camera}.ts`, `src/features/view/commands.ts`, `src/ui/PreferencesDialog.tsx`, `src/ui/prefs/**`, `e2e/view.spec.ts`, `e2e/preferences.spec.ts`. **Depends on:** T8, T9. **Parallel with:** T16.

### T11 — Draw box and room rendering

**Goal:** R5.1 and the visible automatic typing (A1, A2).

**Build:**
- `src/canvas/sceneSync.ts`: room meshes, per-type colours and the override marker. `src/canvas/Legend.tsx` is a small colour legend over the viewport.
- `src/canvas/tools/drawBox.ts` with the height field (`src/ui/HeightPrompt.tsx`).
- `src/features/room/commands.ts`: `room.drawBox`. Without arguments it activates the tool. With arguments it adds the room through `ops.addRoom` in one `transact`. Default key `b`.
- Rev 2: `src/testing/hook.ts` gains `surfaces()` (§3.6): `{ surfaces, violations }` from `deriveSurfaces` and `checkSurfaceInvariants`. `sceneSync.ts` takes face colours from `deriveSurfaces(model)` (`type.effective`).

**Acceptance criteria:**
1. e2e (both browsers): `b`, then two clicks on the grid, then a height of `12'` and Enter creates one room with snapped corners and a height of 3.6576 m. Its six faces are typed floor, roof and 4 external walls in `__solid.surfaces()` (A1). Rev 2: the floor is `ground`, the others `outdoors`, and `violations` is empty.
2. e2e: drawing a second room sharing a wall makes both walls internal. Drawing a room starting on the first room's roof stacks it (base = the lower top), and the lower top becomes a ceiling (A2). Rev 2: the shared walls are each other's partners, as are the lower top and the upper bottom, all with boundary `surface`.
3. e2e: the canvas pixel at a face's `screenPoint` has that face type's colour (one check per type, `readPixels`).
4. e2e: Esc during drawing cancels and adds no undo step. One draw is one undo step: undo removes the room and redo restores it (R5.11).
5. The toolbar "Draw box" button does the same as `b` (A6 pattern).

**Files:** `src/canvas/{sceneSync.ts,Legend.tsx}`, `src/canvas/tools/drawBox.ts`, `src/canvas/Viewport.tsx` (tool wiring and legend only), `src/ui/HeightPrompt.tsx`, `src/features/room/commands.ts`, `src/testing/hook.ts` (rev 2: `surfaces()`), `e2e/draw.spec.ts`. **Depends on:** T7, T10. **Parallel with:** T16, T17 or T22.

### T12 — Selection

**Goal:** R5.5 and the orbit pivot from the selection (R4.5, A5).

**Build:**
- `src/canvas/picking.ts`: raycast to a `(roomId, face)`.
- The `select` tool: click selects, Shift-click toggles, a click on empty space clears.
- `src/features/selection/commands.ts`:
  - `selection.selectSurface { roomId, face, toggle }` (without arguments: the surface under the cursor);
  - `selection.selectRoom` (`s r`: the rooms of the selected surfaces);
  - `selection.selectAll`;
  - `selection.clear` (Esc).
- Highlight in `sceneSync.ts`. `screenPoint` added to the hook.

**Acceptance criteria:**
1. e2e: clicking a wall selects that surface. Shift-click adds a second one, and Shift-click again removes it. Clicking empty space clears (R5.5).
2. e2e: with a surface selected, typing `s` `r` selects the whole room. With nothing selected it reports "not available" and changes nothing (A5).
3. e2e: Esc clears the selection. Esc while a combo is pending only cancels the combo (A8, R3.3).
4. e2e: with a room selected, Shift+middle-drag orbits about that room's bbox centre (`camera().pivot`). With nothing selected, it orbits about the model's centre (R4.5, A10).
5. Picking 50 rooms takes under 2 ms per raycast (logged).

**Files:** `src/canvas/{picking,sceneSync}.ts`, `src/canvas/tools/select.ts`, `src/features/selection/commands.ts`, `src/testing/hook.ts`, `e2e/selection.spec.ts`. **Depends on:** T11. **Parallel with:** T17 or T22.

### T13 — Surface drag and nudge

**Goal:** R5.6–R5.9 in the UI (A4).

**Build:**
- Drag in the `select` tool (§3.6, D9).
- `src/features/surface/commands.ts`: `surface.push { roomId, face, distance }`. Without arguments it pushes every selected surface out one step.
- `src/features/nudge/commands.ts`: the 8 nudge commands (D11). Nudging surfaces uses `pushFace`, nudging rooms uses `moveRooms`, and each run is one `transact`.
- Rev 4, one ray host (D40, T12 follow-up F3): `src/canvas/picking.ts` exports `rayAt(x, y)` from its host and one nearest-hit helper (inclusive edges; on an exact tie a front-facing face wins, then a top face over a wall, then model order). `Viewport.tsx` binds one host. `drawBox.ts` drops its own host (`bindDrawBoxHost`, `createDrawBoxHost`) and its own box test, and `pickTopElevation` uses the helper. Draw box behaves exactly as before. The drag projects `rayAt` onto the face's normal line.
- Rev 4, press ownership (D36 n1): `src/canvas/pointer.ts` sends the moves of an owned press to its owner, not to the active tool.
- Rev 4, mixed selections (D38): nudge moves the selected rooms when any room is selected, and otherwise pushes each selected surface. `surface.push` without arguments pushes the selected surfaces and ignores rooms. A drag starts only on a surface that is itself in the selection, and moves only that surface. Shift-click on empty space keeps the selection (already in `select.ts`; T13 adds the test).

**Acceptance criteria:**
1. e2e (both browsers): selecting a wall and dragging it 2.4 grid steps outward ends 2 steps out (snapped). The room size and `__solid.log()` show exactly one `surface.push`, and one undo restores the size (A4, R2.3).
2. e2e: ArrowRight moves a selected surface out 1 step. Shift+ArrowLeft moves it in 10 steps (clamped at one grid step) (A4, R5.9).
3. e2e: dragging a shared wall keeps both rooms adjacent, and their walls stay internal (R5.8). Rev 2: they are still each other's partners, the overlap in `__solid.surfaces()` matches the new geometry, and `violations` is empty (R5.13).
4. e2e: with a room selected (`s r`), ArrowUp moves it 1 step north and Shift+ArrowRight moves it 10 steps east (R5.7).
5. e2e: snap off, then a drag gives an unsnapped result.
6. e2e: Esc during a drag restores the preview and adds no step.
7. Rev 4, unit (D36 n1): while a tool owns a press, switching the active tool sends that press's moves, up and click to the owner and nothing to the new tool. Moves with no button down go to the active tool.
8. Rev 4, e2e (P1, D38): with a wall selected, Shift-click on empty space keeps the selection. A plain click on empty space clears it.
9. Rev 4, e2e (D38): select room A (`s r`) and Shift-click a wall of room B. ArrowRight moves A one step east, B does not change, and it is one undo step. Pressing on a face of A that is not itself selected and dragging it changes nothing.
10. Rev 4, unit (D40): picking and draw box get the same ray for the same point from the one host. A ray exactly through a roof edge gives the top face in both. T11's draw box tests and T12's picking tests still pass, changed only where they bind the host.

**Files:** `src/canvas/tools/select.ts`, `src/features/{surface,nudge}/commands.ts`, `e2e/edit-surface.spec.ts`, rev 4: `src/canvas/picking.ts`, `src/canvas/tools/drawBox.ts` (host and helper only), `src/canvas/Viewport.tsx` (one ray host only), `src/canvas/pointer.ts` (moves to the owner), and their tests. **Depends on:** T12. **Parallel with:** T15a, T25 or T26.

### T14 — Inspector (rev 2: boundary conditions, partners, overlaps)

**Goal:** R5.12, R5.3 (override UI), A3, unit-aware display of every length (R6.1), and rev 2's read-only surface geometry: boundary condition, partners and overlaps (R5.13, A13.1).

**Build:**
- `src/ui/Inspector.tsx`:
  - with one room selected: name, base elevation, height, width and depth;
  - with one surface selected: also its type, as a select with "Automatic (<auto type>)" plus the five types, and a "Reset to automatic" button;
  - with several selected: a count only.
  - rev 4 (D38): the count is by kind, for example "1 room, 2 surfaces selected", and it shows no fields. A room and one of its own surfaces still count as two items;
- Each field commits on Enter or blur through a command:
  - `room.setName`, `room.setBaseElevation`, `room.setHeight`, `room.setSize`;
  - `surface.setType`, `surface.resetType`.
  - Without arguments, each of these focuses its field.
- Lengths are shown and parsed in the project's current units (`project.settings.units`). The units commands themselves come from T21.
- Invalid input shows a message and runs nothing.
- Rev 2, read-only surface geometry, all from `deriveSurfaces(state.project.model)` (§3.13), in components under `src/ui/inspector/`:
  - **Boundary condition** row for a selected surface: "Outdoors", "Ground" or "Surface (faces another room)". It is plain text, not a field, and no command changes it.
  - **Partners** list when the boundary is `surface`: one row per partner with the partner room's name and face ("Room 2 · West wall"), the overlap size and area in the current units ("6' 0" × 10' 0" · 60.00 ft²"), and a "full" or "partial" tag. Each row is a button that runs `selection.selectSurface { roomId, face }` with source `inspector`, so the user can jump to the partner.
  - **Geometry** disclosure, collapsed by default: the outward normal ("+x, east"), the area, the four vertices in order ("counterclockwise, seen from outside"), and each overlap's four vertices.
  - When the type is overridden and disagrees with the boundary (for example "Internal wall" with boundary Outdoors), a one-line note: "The boundary condition comes from the geometry, not from the type."
  - With one room selected: a **Surfaces** table with one row per face (face, effective type with the override marker, boundary condition, partner count). Each row selects that surface (`selection.selectSurface`).
  - Wall names use plan directions (north = +y, §3.5).

**Acceptance criteria:**
1. e2e: setting the type of an external wall to internal shows it as overridden. It survives pushing that wall, adding a neighbour room, and undo/redo of those edits. "Reset to automatic" restores the automatic type, and that reset can itself be undone (A3).
2. e2e: editing the height to `9' 6"` in IP, then switching to SI with `u t`, shows `2.896 m`. Typing `3 m` sets 3.0 m. Each height edit is one undo step, and the unit switch is none (R5.11, R6.1, D24).
3. e2e: an invalid entry (`abc`) shows an error and adds no step.
4. e2e: the Inspector reflects keyboard nudges right away.
5. Unit: each new command's no-argument behaviour focuses the right field (through a `UiPort` spy).
6. Rev 2, e2e (both browsers, A13.1): open a fixture (through `__solid.run('file.open', { text })`) with A, a room B sharing only part of A's east wall, and a room C stacked on A. Click A's east wall: the Inspector shows boundary "Surface" and one partner, "B · West wall", tagged partial, whose size and area equal the overlap in `__solid.surfaces()`. Clicking that partner row selects B's west wall, which lists A's east wall. A's bottom shows "Ground", C's bottom "Surface" with partner "A · Top", and C's top "Outdoors".
7. Rev 2, e2e (A13.1, moving, resizing and undo through real input): select room B (`s r` from its wall) and press ArrowRight: A's east wall shows "Outdoors" and no partners. Ctrl+Z: the partner and its overlap are back exactly as before. Ctrl+Y: gone again. Ctrl+Z once more, then select A's north wall and push it out with ArrowUp: A's east-wall overlap grows by one grid step, in the Inspector and in `__solid.surfaces()`. Raising A's base elevation by one step in the Inspector makes A's bottom "Outdoors"; undo makes it "Ground". `violations` is empty after every step.
8. Rev 2, e2e: overriding A's east wall to External wall leaves its boundary "Surface" and its partner list unchanged, and shows the note. The Geometry disclosure lists four vertices whose order matches `__solid.surfaces()`.
9. Rev 2, unit: boundary labels, normal labels, overlap sizes and areas format correctly in IP and SI. The Surfaces table lists six rows in the order bottom, top, north, south, east, west.
10. Rev 4, unit (D38): a selection of one room and one surface shows "1 room, 1 surface selected" and no fields. Two surfaces show "2 surfaces selected".

**Files:** `src/ui/Inspector.tsx` (+ CSS), `src/ui/inspector/**` (rev 2), `src/features/room/commands.ts` (property commands), `src/features/surface/commands.ts` (type commands), `e2e/inspector.spec.ts`, `e2e/inspector-surfaces.spec.ts` (rev 2), `e2e/fixtures/partial-and-stacked.solid.json` (rev 2). **Depends on:** T13. **Parallel with:** T15a, T15b, rev 4: T24, T25 or T26.

### T15a — Clipboard format, paste pipeline, copy, cut, delete, paste in place

**Goal:** the core of R5.10 (§3.10): the versioned clipboard format, the pipeline with its strategy interface, the `inPlace` strategy, and copy, cut, delete and paste in place (R5.11, A6, A6.1 in-place part). No preview yet.

**Build:**
- `src/clipboard/format.ts`: `makePayload`, `serializePayload`, `parsePayload` (§3.10), using `validateRoom` from `src/model/project.ts` (T17).
- `src/clipboard/pipeline.ts`: `PlacementStrategy`, `registerStrategy`, `getStrategy`, `beginPaste` and `commitPaste`. `beginPaste` already handles both outcomes of `start` (place at once, or `ctx.setMode` to `pastePreview`), so T15b only adds strategies, commands and UI.
- `src/clipboard/strategies/inPlace.ts`.
- `src/features/clipboard/commands.ts`, with toolbar entries:
  - `edit.copy` and `edit.cut` act on the selected rooms (D13), and cut is one step;
  - `edit.paste` = paste in place (`Ctrl+V`), disabled while the clipboard is empty;
  - `edit.delete` removes the selected rooms;
  - pasted rooms are selected afterwards;
  - with only surfaces selected, copy, cut and delete are disabled and do nothing (owner decision Q6).
  - rev 4 (D38): with rooms and surfaces both selected, copy, cut and delete act on the selected rooms and ignore the surfaces. After cut or delete, the selection keeps only the items whose room still exists.

**Acceptance criteria:**
1. Unit: `serializePayload` → `parsePayload` round-trips a two-room payload with overrides. `parsePayload` rejects a wrong `format`, `version: 2` ("made by a newer version of solid") and a bad room, each with its message. The stored payload is a copy by value: later model edits do not change it.
2. Unit (pluggability): a test-only strategy registered in the test places rooms through `beginPaste` without any change to the pipeline or to `inPlace`. A test-only interactive strategy makes `beginPaste` set `mode` to `pastePreview` and adds no undo step. `commitPaste` is one `transact`: new ids, `" copy"` names, kept overrides, the given offset, and the new rooms selected.
3. e2e (both browsers): for each of copy, cut, paste, delete, undo and redo, the keyboard path and the toolbar path from the same starting project give identical `__solid.state().project`, ignoring new ids (A6).
4. e2e: copy a room, then `Ctrl+V`: the new room has exactly the original's x, y, base, width, depth and height, it is selected, and one undo removes it. Cut, then `Ctrl+V`, puts the room back in its place (R5.10, A6.1).
5. e2e: cut then undo restores the room with the same id. Delete then redo removes it again (R5.11).
6. e2e: with only a surface selected, `Ctrl+C`, `Ctrl+X` and `Delete` report "not available" and change nothing, and the clipboard stays as it was (Q6).
7. e2e: Backspace deletes like Delete. Backspace inside a pending combo edits the combo instead (R3.3).
8. Rev 2, e2e (A13.1, deleting and undoing): with room B sharing part of A's east wall (a two-room project written inline in the spec and opened through `file.open` with `text`; T14 may run at the same time, so this spec does not share T14's fixture file), select B and press Delete: in `__solid.surfaces()` A's east wall is `outdoors` with no partners. Ctrl+Z brings the partner and the same overlap back. Cut B (Ctrl+X), then paste in place (Ctrl+V): the pasted room has a new id, and A's east wall partners its west wall with the same overlap as before. `violations` is empty after every step.
9. Rev 4, e2e (D38): select room A (`s r`) and Shift-click a wall of room B. `Ctrl+C`, then `Ctrl+V`, pastes one room, a copy of A. Select A and B's wall again and press Delete: A is gone, B is unchanged, and the selection holds only B's wall. One undo brings A back.

**Files:** `src/clipboard/{format,pipeline}.ts`, `src/clipboard/strategies/inPlace.ts` (+ tests), `src/clipboard/types.ts` (only if a type needs a fix), `src/features/clipboard/commands.ts`, `e2e/clipboard.spec.ts`. **Depends on:** T12, T17 (`validateRoom`). **Parallel with:** T13, T14, rev 4: T24, T25 or T26.

### T15b — Paste previews: paste at cursor and paste adjacent (rev 3: real-browser A9 checks)

**Goal:** the two interactive paste modes of R5.10, with the ghost, the modal preview and its reassignable keys (A6.1, §3.10, D22, D23, D25). Rev 3: as the first task with real commands in a second context, it also checks context-dependent shortcuts end to end in both browsers (R3.9, A9, D35).

**Build:**
- `src/clipboard/strategies/atCursor.ts` and `adjacent.ts` (§3.10 table), registered with the pipeline.
- `src/features/clipboard/commands.ts`: add `edit.pasteAtCursor` (`Ctrl+Shift+V`) and `edit.pasteAdjacent` (`p a`), with toolbar entries next to Paste.
- `src/features/paste/commands.ts`: `paste.side.left|right|back|front|above|below`, `paste.side.next|prev`, `paste.confirm`, `paste.cancel`, all with `keyContext: 'pastePreview'`, `modes: ['pastePreview']`, category "Paste preview", and the defaults of §3.4. `paste.side.*` are enabled only for strategies with `act` (adjacent).
- `src/canvas/ghost.ts`: the translucent, unpickable ghost (§3.6).
- `src/canvas/Viewport.tsx`: while `mode` is `pastePreview`, gestures still go to the camera; other pointer moves update the ghost through `strategy.pointer` (not the store); a plain left click runs `paste.confirm` with source `mouse` when the strategy has `confirmOnClick`; tools get no pointer events.
- `src/ui/PastePreviewPanel.tsx`, over the viewport: the mode name and the **current** bindings of the preview commands (read from the binding table, so rebinding shows), for example "←→↑↓ PgUp PgDn: side · Tab: next · Enter: place · Esc: cancel".
- `src/testing/hook.ts`: `ghost()`.
- Rev 4 (D36 n2): `src/canvas/pointer.ts` and `Viewport.tsx`: when `mode` leaves `idle` during a tool-owned press, the router calls the owner's `cancel()` at once. The rest of that press (moves, up, click) goes to no tool and not to the preview. A camera gesture keeps running. Starting a preview also calls the active tool's `cancel()`.

**Acceptance criteria:**
1. e2e (both browsers): copy a room, `Ctrl+Shift+V`, move the mouse over two grid points: `ghost()` follows the snapped cursor each time and the model is unchanged. A click places the copy there (its south-west corner on the clicked grid point, same base), selected, as one undo step (A6.1).
2. e2e: Esc during the at-cursor preview leaves the model, the selection and the undo history unchanged, and `mode` returns to `idle` (A6.1).
3. e2e: `p a` shows the ghost on the right (east, touching). ArrowUp moves it to the back (north), PageUp above (base = the original's top), PageDown below. Tab cycles right, back, left, front, above, below, and Shift+Tab goes back. Enter places it. Placed on the right, the shared walls of the original and the copy become internal. Placed above, the original's roof becomes a ceiling (A6.1, A2).
4. e2e: a plain left click also confirms paste adjacent. Esc cancels it with no change.
5. e2e: while a paste-adjacent preview shows, ArrowLeft moves the ghost and does not nudge anything; `Ctrl+Z` and a click on the toolbar Undo button both report "Finish or cancel the paste first" and change nothing (D22, D23). Pan and orbit gestures and `v t` still work, and the preview is still there afterwards.
6. e2e (shortcut manager, R3.6): rebind `paste.side.next` to `Space`, Save: the next preview cycles with Space, and Tab no longer cycles. `ArrowLeft` on `paste.side.left` and on `nudge.left` is not shown as a conflict. Binding `Enter` to `paste.cancel` as well as `paste.confirm` is shown as a conflict. The preview panel shows the new keys. Rev 3 (R3.9, A9, D35), with the default bindings, both browsers: the `ArrowLeft` chips on `nudge.left` and `paste.side.left` show "Global" and "Paste preview", and each has the shared marker naming the other command. The same holds for `Escape` on `selection.clear` and `paste.cancel`. Capture-searching `ArrowLeft` lists exactly `nudge.left` · Global and `paste.side.left` · Paste preview. Save stays enabled throughout.
7. e2e: the toolbar "Paste at cursor" and "Paste adjacent" buttons start the same previews as the keys. After clicking the "Paste adjacent" button, Enter places the copy and does not click the button again.
8. Unit: `adjacent` offsets for every side on a two-room group (bounding-box based); `atCursor` with snap on and off; both strategies with options (`{ side }`, `{ at }`) place at once without a preview; without a pointer position, `atCursor` starts on the originals.
9. Rev 3, e2e (both browsers, R3.9, A9: "binding one shortcut to two commands in different contexts is allowed … each runs only in its own context"). In the shortcut manager, add `PageUp` to `nudge.up` (global; `PageUp` is `paste.side.above` in the paste preview). No conflict is shown, both `PageUp` chips show their contexts and the shared marker, and Save is enabled. Save. Then:
   - with a wall selected, `PageUp` pushes it out one step, exactly like ArrowUp (one `nudge.up` in `__solid.log()`, source `keyboard`);
   - copy a room, `p a`, `PageUp`: the ghost moves above (`ghost()`), the model is unchanged, and the log shows `paste.side.above` and no `nudge.up`. Enter places the copy above;
   - after a reload, both behaviours still hold.
   Then bind `PageUp` to `nudge.down` as well: the manager shows a conflict between `nudge.up` and `nudge.down` in Global and disables Save (same context).
10. Rev 4, e2e (both browsers, D36 n2): with a room on the clipboard, start dragging a selected wall and press `Ctrl+Shift+V` while the button is still down. The drag preview goes away, the preview starts, and the release pushes nothing and places nothing: no `surface.push` in `__solid.log()`, the model is unchanged and `ghost()` is not null. Esc then leaves everything as it was before the drag.
11. Rev 4, unit (D36 n2): when tools turn off during an owned press, the owner gets exactly one `cancel()` and no up or click. A camera gesture running at that moment continues. A draw box waiting for its second click is cancelled when a preview starts.

**Files:** `src/clipboard/strategies/{atCursor,adjacent}.ts` (+ tests), `src/features/clipboard/commands.ts`, `src/features/paste/commands.ts`, `src/canvas/ghost.ts`, `src/canvas/Viewport.tsx` (paste preview routing; rev 4: the press cancel), rev 4: `src/canvas/pointer.ts` (the press cancel), `src/ui/PastePreviewPanel.tsx`, `src/testing/hook.ts`, `e2e/paste-preview.spec.ts`, rev 3: `e2e/shared-shortcuts.spec.ts` (AC 9). **Depends on:** T15a, T16 (AC 6 and 9 use the manager), rev 3: T13 (AC 5, 6 and 9 use the nudge commands), rev 4: T24 (`Viewport.tsx`, which T24 edits first). **Parallel with:** T14, rev 4: T25 or T26.

### T16 — Shortcut manager (rev 3: contexts, shared shortcuts)

**Goal:** R3.1, R3.6, R3.7 and R3.9 in the UI (A7, A9).

**Build:** `src/ui/shortcuts/ShortcutManager.tsx` (+ components) in the dialog host. `keymap.openManager` opens it. It works on a **draft** of the binding overrides, a table from `bindings.createDraft()` (T8), so every command, including one with no defaults, has its own context in the draft (D34):
- **List and search:** every command from `registry.list()`, grouped by category, with name, description and binding chips. Commands with a `keyContext` other than `global` show it ("Active only during a paste preview"). One search box matches the command name, the description or the formatted keys. A "search by keys" toggle captures a key press with the recorder and filters by it. Pan, orbit and zoom are not commands, so they are not listed. A note links to Preferences for mouse gestures (R4.4).
- **Contexts on every binding** (rev 3, R3.6, D35): each binding chip shows its context as a tag, for example `Ctrl+Z · Global` or `ArrowLeft · Paste preview`. The labels come from `src/ui/shortcuts/contexts.ts`: `global` → "Global", `pastePreview` → "Paste preview", and any other context id is shown as it is.
- **Shared shortcuts** (rev 3, R3.9, D35): a chip whose keys are also bound to a different command in another context gets a "shared" marker. It names each other command and its context ("Also: Side left · Paste preview"). It uses its own neutral style, not the conflict style, it is not counted in the conflict summary, and it never disables Save. While keys are being captured for a command, the capture preview also says which commands in other contexts already use them.
- **Search by keys** (rev 3): the result lists every command bound to exactly the captured keys, in every context, one row per command and context, each with the command name and the context tag. It does not filter by the context of the command being edited.
- **Add, edit, remove:** capture through `createRecorder`, with a live preview of the keys. A chip can be removed.
- **Conflicts** (A9): `findConflicts` per context (D22). Shown inline on both commands, plus a summary at the top, each with a "remove the other binding" action. **Save is disabled while exact conflicts exist.** The same keys in two contexts are not a conflict (they are shared, above). Browser-reserved shortcuts get a warning, but are not blocked.
- **Reset:** "Reset" per command and "Reset all" restore the defaults.
- **Save and Cancel:** Save runs `keymap.apply { overrides }`. Cancel discards the draft.
- **Export and import:** Export downloads `solid-keymap.json`. Import reads a file into the draft and shows any errors.

**Acceptance criteria:**
1. e2e (both browsers):
   - rebind `edit.undo` to the combo `u n`, `edit.copy` to `Alt+C`, and `selection.selectRoom` to `Ctrl+Shift+R`, then Save;
   - the new shortcuts work, and the old `Ctrl+Z`, `Ctrl+C` and `s r` no longer do;
   - after a reload they still work;
   - export, then Reset all, then import the file, then Save: the new bindings are back (A7).
   `Ctrl+Shift+R` is a hard reload in both browsers, so the test first checks that capturing it shows the browser-reserved warning. It then uses `Ctrl+Alt+R` for `selection.selectRoom` instead.
2. e2e: binding `Ctrl+Y` to `edit.copy` shows a conflict with `edit.redo` on both rows, names the context ("Global"), and disables Save. Removing one makes Save available (A9).
3. e2e: searching "undo" finds `edit.undo`. Capture-searching Ctrl+Z lists `edit.undo` with the context tag "Global". Rev 3: capture-searching `Ctrl+Y` lists `edit.redo` · Global.
4. e2e: global shortcuts do not fire while the manager is open (D16). Esc closes it without saving.
5. e2e: Reset on one command restores only that command's defaults.
6. e2e: the manager lists no pan, orbit or zoom entry, and shows the note pointing to Preferences (R4.4). Rev 3: every binding chip shown has a context tag. (At this point every real command is `global`, so cross-context checks with real commands are in T15b AC 6 and 9.)
7. Rev 3, component test (jsdom with `@testing-library/react`, both already dev dependencies; R3.6, R3.9, A9). Register the app's commands (`registerAll`) and these test-only commands: `test.a` (`global`, default `ArrowLeft`), `test.b` (`keyContext: 'testPreview'`, default `ArrowLeft`), `test.c` (`keyContext: 'testPreview'`, **no** defaults) and `test.d` (`global`, no defaults). Each bullet below starts from a freshly rendered manager:
   - the `ArrowLeft` chips of `test.a` and `test.b` show "Global" and "testPreview", and each has the shared marker naming the other command and its context. No conflict is shown, the conflict summary is empty, and Save is enabled;
   - capture-searching `ArrowLeft` lists `test.a` · Global and `test.b` · testPreview (plus any other command bound to `ArrowLeft`, each with its context);
   - binding `ArrowLeft` to `test.c` (no defaults) shows a conflict between `test.b` and `test.c` in testPreview and disables Save. `test.a` stays shared, not in conflict. This proves that `test.c` has its context without defaults (D34). Removing the binding enables Save again;
   - binding `ArrowLeft` to `test.d` shows a conflict with `test.a` in Global and disables Save;
   - adding `Ctrl+Y` to `test.b` shows no conflict with `edit.redo`, and both `Ctrl+Y` chips show the shared marker. Save is enabled, and a `registry.onRun` spy sees `keymap.apply` with `test.b: ['ArrowLeft', 'Ctrl+y']` in its overrides.

**Files:** `src/ui/shortcuts/**` (rev 3: `contexts.ts` and the component test), `src/features/keymap/commands.ts`, `e2e/shortcut-manager.spec.ts`. **Depends on:** T8. **Parallel with:** T10 or T11.

### T17 — Save, Open, New (rev 2: north angle and site in the file)

**Goal:** R6.2, R6.3 (project side), A13, and rev 2's file side of R6.4 and A13.1.

**Build:**
- `src/model/project.ts` (§3.8), including `validateRoom` for T15a. Rev 2: it writes and reads `northAngle` and `site`, validates them with `validateSite` from `src/model/site.ts` (T7), and writes no derived surface data (D26).
- `src/features/file/commands.ts`:
  - `file.new` asks for confirmation if the project has changed, then starts the empty model (rev 2: `northAngle` 0, empty site) with `settingsFromPrefs(state.prefs)` (T21);
  - `file.save` downloads the file, with the project's settings;
  - `file.open { text }` loads the given text, and without arguments opens the picker. The opened project uses the file's units, grid size and snap, and the preferences do not change (D24).
- After a new or open, the history is cleared and the selection is empty.
- A dirty flag and the `beforeunload` guard.

**Acceptance criteria:**
1. Unit: `toProjectJson` → `fromProjectJson` round-trips a model with overrides and both unit systems. Each rejection case in §3.8 gives its message. `validateRoom` accepts a valid room and rejects each bad field.
2. e2e (both browsers): draw 3 rooms (one stacked) and override a type, then Save. Catch the download, reload the page, Open that file through the file chooser. `__solid.state().project` deep-equals the saved one, and undo is unavailable (A13, R6.2).
3. e2e: opening an invalid file leaves the current model unchanged and shows the error.
4. e2e: `Ctrl+S` and `Ctrl+O` do not trigger the browser's own save/open dialogs (`preventDefault`).
5. e2e (R6.3, A13): with preferences IP / 1 ft / snap on, open a file saved with SI / 0.5 m / snap off. The project shows SI, 0.5 m and snap off, and `state.prefs` is unchanged. `Alt+N` (new) then gives IP / 1 ft / snap on again.
6. Unit: changing units, grid or snap marks the project as changed, so `file.new` asks for confirmation.
7. Rev 2, unit (R6.4): a model with `northAngle` 30 and the full Denver site of §3.8 round-trips exactly; a model with an empty site round-trips with `null`s. A file without `northAngle` and `site` opens with 0 and an empty site. A non-finite `northAngle` and each out-of-range site field of §3.14 are rejected with a message naming the field. The saved JSON has no surface, partner or boundary keys.
8. Rev 2, unit (R5.13, A13.1): for the §3.13 fixtures R3, T2 and ST3, `deriveSurfaces` of the reopened model deep-equals `deriveSurfaces` of the saved one (ids, vertices, boundaries, partners and overlaps).
9. Rev 2, e2e (R6.4, A13.1): open a file with `northAngle` 30 and the Denver site, Save it, reload, Open the download: `__solid.state().project.model.northAngle` and `.site` are unchanged. `Alt+N` gives `northAngle` 0 and an empty site. (The dialog that edits them is T22.)
10. Rev 2, unit: a change to `northAngle` or `site` marks the project as changed.

**Files:** `src/model/project.ts` (+ test), `src/features/file/commands.ts`, `src/features/file/dirty.ts` (compares the current `ProjectState`, model and settings, with the one last saved, opened or created, and installs the `beforeunload` guard), `e2e/file.spec.ts`. **Depends on:** T6, T7 (rev 2: `site.ts`), T8, T21. **Parallel with:** T11 or T12.

### T22 — Project settings: north angle and site (new in rev 2)

**Goal:** R6.4 in the UI: the Project settings dialog and its undoable command (§3.14, D31, D32), and A13.1's "north angle and site data survive save and open".

**Build:**
- `src/features/project/commands.ts`: `project.openSettings` (`p s`, toolbar entry "Project settings", opens dialog `project`) and `project.applySettings { northAngle?, site? }` (validates with `validateSite` and `normalizeNorthAngle` from T7, returns `bad-args` with the field and range, otherwise one `transact('Project settings')` through `setSiteSettings`; with no arguments it opens the dialog).
- `src/ui/ProjectSettingsDialog.tsx`: the modal dialog of §3.14, working on a draft. North angle in degrees; site name, latitude, longitude, time zone and elevation, each blank when unset; elevation in the project's units through `units.ts`. Inline validation; Save disabled while a field is invalid; Save runs `project.applySettings` once with source `dialog`; Cancel and Esc discard. The two notes of §3.14.
- `src/ui/DialogHost.tsx`: render `ProjectSettingsDialog` for `dialog === 'project'`.

**Acceptance criteria:**
1. Unit: `project.applySettings { northAngle: 30, site: { name: 'Denver', latitude: 39.75, longitude: -104.87, timeZone: -7, elevation: 1610.26 } }` is one undo step. Undo restores 0 and an empty site, and redo re-applies. The same values again add no step. `northAngle: -30` stores 330. Latitude 91, longitude −181, time zone 15, elevation −301 m and `NaN` each return `bad-args` naming the field and its range, and change nothing.
2. Unit: `project.applySettings` with no arguments, and `project.openSettings`, set `dialog` to `project`. Neither adds an undo step.
3. e2e (both browsers, R6.4): `p s` opens Project settings. Type north 30, name "Denver", latitude 39.75, longitude −104.87, time zone −7 and elevation `5283'` (IP), then Save. `__solid.state().project.model` holds them, with elevation 1610.258 m ± 1 mm. After the dialog closes, one Ctrl+Z restores every field at once and Ctrl+Y re-applies them.
4. e2e (A13.1): after step 3, Ctrl+S, reload, then Open the downloaded file through the file chooser. The model's `northAngle` and `site` are unchanged, and reopening the dialog shows the same values (elevation in the project's units).
5. e2e: latitude `95` shows an inline message and disables Save. Cancel and Esc each close the dialog with no change and no undo step. Clearing a field and saving stores `null` for it.
6. e2e: the toolbar "Project settings" button opens the same dialog as `p s`. While the dialog is open, shortcuts are paused (D16). After `u t`, the elevation field shows metres.
7. Unit: the dialog shows no units, grid or snap fields, and shows the note pointing to Preferences.

**Files:** `src/features/project/commands.ts` (+ test), `src/ui/ProjectSettingsDialog.tsx` (+ CSS, + test), `src/ui/DialogHost.tsx`, `e2e/project-settings.spec.ts`. **Depends on:** T7, T8, T17. **Parallel with:** T11 or T12.

---

### T24 — Draw box on the ground (new in rev 4, Q17)

**Goal:** owner decision Q17 = C. Roof edges stay inclusive, and a held modifier starts a box on the ground (R5.1, A2). The modifier is bound in Preferences under the gesture rules (R4.4, §3.9, D39).

**Build:**
- `src/prefs/gestures.ts`: add `drawOnGround` to `GESTURES`, default `Alt+Left`. Its chords must be the left button with at least one modifier; `checkGestureChords` refuses others with "Draw box on the ground needs the left button and a modifier." Export `cameraGestureFor(prefs, chord)`, which returns only `pan`, `orbit` or `zoom`.
- `src/canvas/Viewport.tsx`: the router's `gestureFor` uses `cameraGestureFor`, so an `Alt+Left` press goes to the tool. No other change.
- `src/canvas/tools/drawBox.ts`: on the first press, if the press's chord is bound to `drawOnGround`, the base is 0 and the first corner is the ground point under the cursor. Otherwise T11's rule applies, through T13's helper. The second corner, the height field and Esc do not change. Pressing or releasing the modifier after the first press changes nothing.
- Preferences (`src/ui/PreferencesDialog.tsx`, `src/ui/prefs/**`): a "Draw box on the ground" row with its hint, capture, chips, conflict display and reset, like the other rows.
- `src/features/prefs/commands.ts`: `prefs.setGestures` accepts the new id, and its description names it.

**Acceptance criteria:**
1. Unit: the defaults include `drawOnGround: ['Alt+Left']`. `prefs.setGestures` and the Preferences draft refuse `Alt+Middle`, `Alt+Right` and plain `Left` for it, with the message, and accept `Ctrl+Shift+Left`. Binding `Alt+Left` to pan as well shows a conflict on both rows and blocks Save. `cameraGestureFor` never returns `drawOnGround`.
2. Unit (T11's rule kept): without the modifier, a ray onto a roof gives the roof's elevation, a ray exactly through a roof edge gives the roof, and a ray that hits a wall in front of a roof gives the ground. With the modifier, all three give 0.
3. e2e (both browsers, real mouse and keyboard): draw room A (base 0, height 3 m). A plain first press at A's roof centre (`screenPoint(A, 'top')`) starts a box whose base is A's top. The same press with Alt held starts a box with base 0, at the ground point under the cursor. Each finished box is one `room.drawBox` and one undo step.
4. e2e: an Alt press-and-drag draws a ground footprint and the camera does not move (`camera()` unchanged). Alt with two clicks works too.
5. e2e: rebind it in Preferences to `Ctrl+Shift+Left` through the capture area, Save, reload. `Ctrl+Shift` on the first press now draws on the ground, and Alt on the first press stacks again.
6. e2e (K17): after an Alt press, the next shortcut still reaches the app (`Ctrl+Z` undoes).

**Files:** `src/prefs/gestures.ts` (+ test), `src/canvas/tools/drawBox.ts` (+ tests), `src/canvas/Viewport.tsx` (the gesture lookup only), `src/ui/PreferencesDialog.tsx`, `src/ui/prefs/**`, `src/features/prefs/commands.ts`, `e2e/draw-ground.spec.ts`. **Depends on:** T13 (the ray host and helper in `drawBox.ts`, and `Viewport.tsx`). **Parallel with:** T14, T15a, T25 or T26. Not with T15b, which also edits `Viewport.tsx`.

### T25 — Open asks before discarding unsaved changes (new in rev 4, Q18)

**Goal:** owner decision Q18. Open asks before it throws away unsaved changes, like New (R6.2, §3.8, D41).

**Build:**
- `src/features/file/commands.ts`: `file.open` takes `{ text: string; discard?: boolean }`. With `text` it parses and checks the file first. A bad file shows its error as today and asks nothing. For a good file, if `isDirty()` and `discard` is not `true`, it asks `confirmDiscard()`, whose text is "Discard the changes to the current project?". OK loads the file as today ("Opened project"). Cancel returns with nothing changed and no status message, and the run event still says `ran: true`, as New does.
- The chooser path does not change: choose, read, then `file.open { text }` with source `dialog`. So the question comes after the choice and before the load.
- Tests that open over unsaved changes pass `discard: true`, or accept the dialog.

**Acceptance criteria:**
1. Unit: with unsaved changes and a good file, a declined question leaves the model, the settings, the selection, the undo history and the unsaved-changes state as they were, with no status message. An accepted question loads the file, empties the history and marks the project saved. `discard: true` never asks. A saved project never asks. A bad file shows its error and never asks. `discard: 'yes'` is `bad-args`.
2. Unit: in the chooser path the question is asked only after the file is chosen and read. A cancelled chooser or an unreadable file asks nothing.
3. e2e (both browsers): the test at `e2e/file.tester.spec.ts:64` ("Open with unsaved changes opens without asking") is flipped. With an unsaved edit, `Ctrl+O` and a chosen file show exactly one dialog with the exact text. Dismissing it leaves the project and the undo history as they were, and "Opened project" does not show. Accepting it opens the file, and the test's other checks (extra keys ignored, −30 becomes 330) still pass.
4. e2e: Open on a saved or new project shows no dialog.
5. Every existing unit and e2e test that opens a file still passes.

**Files:** `src/features/file/commands.ts`, `src/features/file/commands.test.ts`, `e2e/file.spec.ts`, `e2e/file.tester.spec.ts`. **Depends on:** T17. **Parallel with:** any remaining task except T19.

### T26 — Keymap tidy-ups (new in rev 4, card t_11635abb)

**Goal:** close the T5 follow-ups from PR #15 (card t_11635abb). No behaviour change.

**Build:**
1. `packages/keymap/test/t5.round5.test.ts:43`: between `ib.focus()` and `ii.focus()`, check that `onEnd` has not been called and the sequence is still pending.
2. `docs/tasks/t_af0452c7/OWNER_GUIDE.md:16`: run the quick start from the checkout root.
3. `docs/tasks/t_af0452c7/TEST_REPORT.md:167`: fix the checklist numbering (Chromium = 3, exact-head CI = 4, detach on its own) and link CI run 48402210216.
4. `packages/keymap/README.md`: say that an element-scoped attach does not follow a host that is moved between nested roots; detach and attach again after the move. This is documented, not handled in code.
5. `packages/keymap/README.md`: say that iframes are not observed; attach inside the iframe's own window instead.
6. No CI step is added (D45). The PR says why.

**Acceptance criteria:**
1. The new check fails if the matcher ends the sequence on the first focus move (the tester shows this with a mutation), and the suite passes.
2. The keymap README states both limits in its attach section.
3. The two task documents are fixed as listed.
4. `npm test` (including `packages/keymap/test/readme.test.ts`) and `npm run check:keymap` pass.
5. When T26 merges, card t_11635abb is closed.

**Files:** `packages/keymap/test/t5.round5.test.ts`, `packages/keymap/README.md`, `docs/tasks/t_af0452c7/OWNER_GUIDE.md`, `docs/tasks/t_af0452c7/TEST_REPORT.md`. **Depends on:** T5. **Parallel with:** any remaining task except T19, which checks `packages/keymap/README.md` last.

### T27 — Keep gesture overrides stored before T24 (new in rev 5, Q19)

**Goal:** owner decision Q19 = (a), D46, §3.11. A stored camera override on `Alt+Left` no longer wipes the user's other gesture overrides when `drawOnGround` arrives with the same default chord. No new storage key, no version bump.

**Build:**
1. `src/prefs/schema.ts`, `parseGestures`: when `finishOverrides(kept)` fails with a conflict and `kept` has no `drawOnGround` entry, try `finishOverrides({ ...kept, drawOnGround: [] })`. If that passes, return its overrides and push one problem: `Preferences: "<chord>" is bound to <gesture>, so "Draw box on the ground" has no chord now. Pick one in Preferences.`, where `<chord>` is the formatted default `drawOnGround` chord and `<gesture>` the camera gesture that holds it. If it fails too, or the first failure was not a conflict, keep T21's rule and message unchanged.
2. Take the default chord from `DEFAULT_GESTURES.drawOnGround`, not a literal, so a later default change still works. Put any helper that needs the gesture table in `src/prefs/gestures.ts`.
3. Loading never writes the record (T21's saver writes only on a change, §3.11).
4. Check that the Preferences dialog already shows an unbound `drawOnGround` row ("no binding", T10's `nobinding-<id>`) and lets the user record a chord there. If it does not, fix it in this task and say so in the PR.

**Acceptance criteria:**
1. Unit (`src/prefs/schema.test.ts`): a stored record `{ gestures: { orbit: ["Alt+Left"] } }` loads with `orbit` = `Alt+Left`, `drawOnGround` = `[]`, the other gestures at their defaults, and exactly one problem that names `Alt+Left`, orbit and "Draw box on the ground". The same holds for `pan` and `zoom` on `Alt+Left`, and with other overrides in the record (all of them are kept).
2. Unit: these keep T21's rule (all gesture overrides fall back to the defaults, T21's message): two camera gestures on one chord; a stored `drawOnGround: ["Shift+Left"]` with `pan: ["Shift+Left"]`; a conflict between camera gestures in a record that also hits the `drawOnGround` default.
3. Unit: a record with no conflict loads exactly as before, with no problem. A record that already holds `drawOnGround: []` with `orbit: ["Alt+Left"]` loads with no problem.
4. Unit: `serializePrefs` of the loaded prefs writes `drawOnGround: []`, and parsing that text again gives the same prefs with no problem (round trip, so the message stops after the next save).
5. Unit (`src/prefs/storage.test.ts` or the schema test): `loadPrefs` with a fake store calls `setItem` zero times for the record in AC 1.
6. e2e (`e2e/prefs.spec.ts`, both browsers): with `localStorage` seeded before load (`addInitScript`) with `{ format: "solid-prefs", version: 1, gestures: { orbit: ["Alt+Left"] } }`, the status bar (the feedback line) shows the AC 1 message. The Preferences dialog shows orbit as `Alt+Left` and "Draw box on the ground" with no binding. An Alt+left drag on the canvas orbits the camera (the view direction from `__solid.camera()`, `target − position`, changes) and starts no box. Change the grid size and reload: the message does not show again, and orbit is still `Alt+Left`. Canvas reads follow §3.7's poll rule (D48).
7. `solid.keymap.v1` is not read or written by any of this (the two stores stay apart, §3.11).

**Files:** `src/prefs/schema.ts`, `src/prefs/gestures.ts` (only for a helper), `src/prefs/schema.test.ts`, `src/prefs/storage.test.ts`, `e2e/prefs.spec.ts`; the Preferences dialog (`src/ui/PreferencesDialog.tsx`, `src/ui/prefs/**`) only if build step 4 finds a gap. **Depends on:** T24 (merged). **Parallel with:** T18 or T28. **Owner approval before merge:** no. It changes how stored preferences load, but only on the conflict path, keeps the record shape, writes nothing on load, and is the owner's chosen option.

### T28 — Canvas focus and small test gaps (new in rev 5)

**Goal:** D47 (T14 design note D3): a press on the canvas gives the keys back to the app. Also close the small T15b follow-ups n5, n6 and R1/R2 from PR #34.

**Build:**
1. `src/canvas/Viewport.tsx`: at the start of the canvas `pointerdown` handler, before the orbit cube, gestures and tools, if `document.activeElement` is an `HTMLElement` that is not `document.body` and is not inside the viewport's container element, call its `blur()` (§3.6 "Focus"). The height prompt is inside the viewport and keeps its focus. Do not change the existing `preventDefault` calls.
2. n5, `src/canvas/tools/drawBox.test.ts`: a unit test that with the `drawBox` tool active and a paste preview showing (`mode.kind === 'pastePreview'`), an Escape keydown is not consumed by `attachDrawBoxKeys` (`defaultPrevented` stays false and the draw state does not change). A mutation that removes the `mode.kind !== 'idle'` check must fail it.
3. n6, `src/features/clipboard/commands.ts`: register the strategies from a typed array (for example `PlacementStrategy<any, any>[]`, with a lint exception on that one line if needed), and remove `as never`. A strategy whose type does not fit `registerStrategy` must fail `npm run typecheck` (the developer shows this once in the PR with a scratch change that is not committed).
4. R1, `e2e/paste-preview.spec.ts` (the AC5 orbit check): also compare an orbit-only field, the view direction from `__solid.camera()` (`target − position`, normalized), before and after the Shift+middle drag. A mutation that routes orbit to pan must fail it.
5. R2, `docs/tasks/t_df56b2fb/OWNER_GUIDE.md:7-8`: "View commands (pan, orbit, zoom) and dialog completion work during a preview."

**Acceptance criteria:**
1. e2e (new `e2e/focus.spec.ts`, both browsers): select a surface, focus the surface type list in the Inspector, click a room on the canvas, then press ArrowRight. The selection changes as the click asks, the focused element is no longer the list (`document.activeElement` is `body` or the canvas), the surface type is unchanged, and ArrowRight runs the command it is bound to in that context (one new keyboard entry in `__solid.log()` with `ran: true`, and the selected room moves). The same check with the Inspector's width field typed into first: the click commits the field (one undo step, as T14) and the next arrow key nudges.
2. e2e: the same canvas click with the Preferences dialog closed and a toolbar button focused (Tab to it) leaves nothing outside the viewport focused, and Enter afterwards does not run that button's command.
3. e2e: during draw box, with the height prompt open and its field focused, a canvas click behaves exactly as on `main` before T28, and the new rule does not blur the prompt's field (it is inside the viewport). T11's draw e2e stays green unchanged.
4. Unit: the n5 test exists and fails under the mutation in build step 2.
5. `npm run typecheck` and `npm run lint` pass with no `as never` left in `src/features/clipboard/commands.ts`.
6. The AC5 orbit check fails under a mutation that routes orbit to pan (the tester shows this), and passes on the real code in both browsers.
7. Canvas reads in the new and changed specs follow §3.7's poll rule (D48).

**Files:** `src/canvas/Viewport.tsx`, `e2e/focus.spec.ts` (new), `src/canvas/tools/drawBox.test.ts`, `src/features/clipboard/commands.ts`, `e2e/paste-preview.spec.ts`, `docs/tasks/t_df56b2fb/OWNER_GUIDE.md`. **Depends on:** T14, T15b (both merged). **Parallel with:** T18 or T27. **Owner approval before merge:** no.

## 7. Tasks: responsiveness and documentation

### T18 — Responsiveness with 50 rooms

**Goal:** R4.6, measured and fixed where needed.

**Build:**
- `e2e/fixtures/rooms-50.solid.json`: 25 rooms in a 5×5 grid, ×2 storeys, all adjacent. A script generates it.
- `__solid.perf()`: per-event main-thread time (command + surface derivation + scene sync, through `performance.measure`) and rAF frame intervals.
- `e2e/perf.spec.ts` runs scripted orbit, pan, drag, 20 nudges, and a paste-at-cursor ghost of 10 rooms following 50 pointer moves, on the fixture.
- Fix any hot spots found.

**Acceptance criteria:**
1. In the sandbox, in Firefox (Xvfb, llvmpipe) and Chromium (SwiftShader), with 50 rooms:
   - per-event main-thread time p95 ≤ 8 ms for drag pointermove, for a nudge, and for a ghost pointermove;
   - frame interval p95 ≤ 34 ms during a scripted orbit.
   The PR and TEST_REPORT.md record median and p95 per browser.
2. CI runs `perf.spec.ts` in report-only mode (it logs the numbers and never fails on them, because runner hardware varies). The sandbox numbers are the gate.
3. Each nudge on the fixture is still one undo step. Surface types are correct after 20 nudges (a regression check). Rev 2: `__solid.surfaces().violations` is empty after the nudges, and the fixture's partner count (every shared wall, floor and ceiling pair) is as generated. The drag preview's per-move time includes `deriveSurfaces` on the preview model.
4. Manual, by the owner in the T19 walk: no visible lag on the owner's Mac in Firefox and Chrome (R4.6).

**Files:** `e2e/perf.spec.ts`, `e2e/fixtures/rooms-50.solid.json`, `scripts/make-fixture-50.mjs`, `src/testing/hook.ts`, plus any perf fixes, listed in the PR (normally `src/canvas/sceneSync.ts`, `src/canvas/ghost.ts`, rev 2: `src/model/surfaces.ts`). **Depends on:** T13, T14, T15b, T17. **Parallel with:** T23 (merged); rev 4: T25 or T26.

### T23 — Design notes: ENERGYPLUS_INTERFACE.md and FLUID_INTERFACE.md (new in rev 2, docs only)

**Goal:** R7.2, R7.3 and R7.4: two design notes, not contracts, that agree with each other and with the model as built (D33).

**Build (docs only):**
- `docs/ENERGYPLUS_INTERFACE.md` (R7.3), with one section per SPEC bullet:
  1. **Model mapping.** A table from solid to EnergyPlus objects and fields: room → `Zone` (and whether to use `Space`); surface type → `BuildingSurface:Detailed` Surface Type (`Floor`, `Wall`, `Ceiling`, `Roof`); boundary condition → Outside Boundary Condition (`Outdoors` with sun and wind exposure, `Ground`, `Surface` with the partner piece in Outside Boundary Condition Object), and the other EnergyPlus values a later phase may want (`Adiabatic`, `Foundation`, the slab and basement preprocessors); partners and **splitting** (the algorithm of §3.13 "Later splitting", and why EnergyPlus needs it, V1); vertex order (`GlobalGeometryRules` UpperLeftCorner, Counterclockwise, and the Relative or World choice); `northAngle` → `Building` North Axis, and why it is ignored with World coordinates (V4); site → `Site:Location` (V5); surface naming (unique names from room names and faces, or ids).
  2. **Planned route.** solid writes epJSON with one `ZoneHVAC:IdealLoadsAirSystem` per room (with its equipment connections and thermostat), no HVAC system, and design days, runs EnergyPlus, and reads the room loads from its output. Spawn of EnergyPlus later takes the same building, but as an IDF at Spawn's pinned EnergyPlus version, and it removes HVAC objects itself (V6). The note names the conversion step and leaves the version question open.
  3. **Shading.** EnergyPlus computes shading from geometry. The inputs solid will need later: windows and doors (`FenestrationSurface:Detailed`), overhangs and fins, site shading (neighbours, trees), and blind or shade controls. Each with its EnergyPlus object family and what solid's model would need to hold.
  4. **Loads direction** (the owner's direction, SPEC §8): a single peak heating and cooling load per room is acceptable only for the first loads round; the target is transient loads on **monthly design days, cooling and heating**. Monthly cooling design conditions exist as published climatic design data; monthly heating design days do not, so solid will likely generate them from weather data. The note lists at least three options for generating them (for example: statistics of the weather file per month; the coldest actual days per month from the weather file run as weather-file days; a design-day shape fitted to monthly extremes), with the pros, cons and open questions of each, including the weather data source.
  - A **Sources** section: each EnergyPlus statement names the I/O Reference section (and version) or source file it rests on. It includes §2's V1–V6.
- `docs/FLUID_INTERFACE.md` (R7.2, R7.4), a sketch and not a contract:
  - the hand-off is a **time series per room, per design day**, for heating and for cooling. A single peak load per room is the special case of the first round (for example a series of one value per design day), so neither project builds around a single number;
  - a sketch of the JSON shape: rooms keyed by solid's room `id` and `name`, design days with their kind (heating or cooling), month and time step, and per room and design day the sensible (and, if available, latent) load series with units;
  - how a fluid `room` object could pick these up (a JSON file imported into fluid, matched by an id field stored on the fluid room), which fields fluid would need, and what stays open;
  - written by reading fluid's docs read-only. Nothing is changed in fluid. Questions for fluid go to an issue on jwiens-agent/fluid only if one is actually needed (rule H).
- Each note links to the other and to SPEC §8.

**Acceptance criteria:**
1. `docs/ENERGYPLUS_INTERFACE.md` exists, says it is a design note and not a contract, and has a section for each of the four R7.3 bullets with the content listed above. The reviewer checks it bullet by bullet against SPEC R7.3.
2. Every EnergyPlus object, field and value named in the note exists in the EnergyPlus version the note cites (the reviewer spot-checks at least five against the IDD). The mapping table agrees with §3.13 and §3.14 and with the code on `main` (type names, boundary values, vertex order, `northAngle` meaning).
3. The heating design-day section lists at least three options, each with pros, cons and open questions, and names the open questions of SPEC §8.
4. `docs/FLUID_INTERFACE.md` says it is a sketch, describes the hand-off as time series per room per design day for heating and cooling with the single peak as a special case (R7.4), and names its open questions (R7.2).
5. The PR changes only these two files.

**Files:** `docs/ENERGYPLUS_INTERFACE.md`, `docs/FLUID_INTERFACE.md`. **Depends on:** T7, T17, T22 (so the note matches the model, the file and the dialog as built). **Parallel with:** T14 or T18.

### T19 — Docs, Phase 1 acceptance walk

**Goal:** R7.1, A14, and a recorded walk of A1–A14, A6.1 and A13.1 (rev 2). The two interface notes moved to T23 (D33).

**Build (docs only):**
- `README.md`: what solid is, requirements, install, run, build, test, e2e (with the sandbox notes), and the project layout, with links to the two interface notes.
- `docs/OWNER_GUIDE.md`: the screen layout; drawing rooms; selecting; drag and nudge; the Inspector and overrides; rev 2: **boundary conditions, partners and overlaps** in the Inspector (what Outdoors, Ground and Surface mean, what "partial" means, that the boundary comes from the geometry and not the type, and that a partly shared surface is not split in Phase 1); units and grid; navigation and the orbit cube; **Preferences** (units, grid and snap as defaults for new projects, and mouse gesture bindings with the reserved plain left/right clicks); rev 2: **Project settings** (north angle as EnergyPlus's North Axis, plan north versus true north, and the site fields); copy, cut and the **three paste modes** with the preview keys; the shortcut manager (both shortcut kinds, combos, contexts, conflicts, export/import; rev 3: the context tag on each binding, shortcuts shared across contexts such as the arrow keys for nudge and paste side, and why a share is not a conflict); save/open; the default shortcut table and the default gesture table. Short sentences, with steps the owner can follow.
- `packages/keymap/README.md`: final check against the code, including the gesture module.
- `docs/ACCEPTANCE.md`: a table of A1–A14, A6.1 and A13.1, each with the test(s) that cover it, the tester's sandbox result in Firefox and Chromium, the CI Chrome result, and the owner's manual checklist (§9).
- Rev 4: the owner guide explains the draw-box ground modifier (Alt by default, how to change it in Preferences, and K17's limits) and Open's question about unsaved changes. `docs/ACCEPTANCE.md` names T24 and T25 in the A2, A10 and A13 rows, and lists §9 item 10.
- Rev 5: the owner guide says that a canvas click gives the keys back to the app (D47); that during a paste preview the view commands (pan, orbit, zoom) and dialog completion still work (D49); that preferences saved before the ground modifier existed may load with "Draw box on the ground" unbound, and how to set it (D46); and, under known limits, that during a surface drag the selection highlight stays at the wall's stored position until release (D50). `docs/ACCEPTANCE.md` names T27 and T28 in the rows they touch (at least A6.1 for T28, and for T27 the row that covers preferences and gesture bindings) and lists §9 item 11. The README's e2e section points to §3.7's poll rule for new specs (D48).

**Acceptance criteria:**
1. Every A1–A14, A6.1 and A13.1 row in `docs/ACCEPTANCE.md` names its automated tests and their results at `main`'s current head in both sandbox browsers and in CI (A12, A14). The A13.1 row names at least T6 AC 7, T7 AC 8–9, T14 AC 6–7, T15a AC 8, T17 AC 9 and T22 AC 4. Rev 3: the A9 row names at least T3 AC 5, T4 AC 13, T8 AC 8, T16 AC 2 and 7, and T15b AC 6 and 9.
2. Following the README from a clean clone works (the tester follows it word for word).
3. The owner guide covers every R3.8 default, every paste preview key, every default gesture binding and every toolbar command (a tester checks this against `registry.list()` and `src/prefs/gestures.ts`), and rev 2's boundary conditions and Project settings.
4. The README links `docs/ENERGYPLUS_INTERFACE.md` and `docs/FLUID_INTERFACE.md` (written in T23).

**Files:** `README.md`, `docs/OWNER_GUIDE.md`, `docs/ACCEPTANCE.md`, `packages/keymap/README.md`. **Depends on:** T16, T18, T23, rev 4: T24, T25, T26 (T26 edits `packages/keymap/README.md` first), rev 5: T27, T28.

---

## 8. Requirement traceability

| Requirement | Tasks |
| --- | --- |
| R1.1 browser app, Firefox and Chrome | T1, every e2e task |
| R1.2 keymap package | T3, T4, T20, T5, T26 (rev 4) |
| R1.3 CI on PRs | T1 |
| R2.1–R2.4 command API, undo, list | T2 (+ every feature task registers its commands) |
| R3.1, R3.6 bind anything, manager | T3, T4 (rev 3: a command with no defaults keeps its context when bound), T8, T16, T15b (preview keys) |
| R3.2, R3.3 modifier shortcuts and combos | T3, T4, T8 |
| R3.4 combo panel | T8 |
| R3.5 editable fields | T5, T8 |
| R3.7 persistence, export/import | T5, T8, T16 |
| R3.8 defaults | T8 (+ each command's task) |
| R3.9 context-dependent shortcuts (rev 3) | T2 (`keyContext` on `Command`), T3 (contexts in bindings, conflicts per context), T4 (matcher contexts; command → context map, D34), T8 (dispatcher contexts; map from the registry), T16 (context tags, shared marker, key search across contexts, D35), T15b (real preview keys; real-browser checks), T5 and T19 (docs) |
| R4.1 grid, snap | T9, T21, T10 |
| R4.2 orbit cube | T10 |
| R4.3 middle pan, Shift+middle orbit, wheel zoom | T9 |
| R4.4 gesture bindings in user preferences | T20, T21, T9, T10, T16 (not listed there), T24 (rev 4: the `drawOnGround` entry) |
| R4.5 orbit centre | T9, T12 |
| R4.6 responsive with 50 rooms | T18 |
| R5.1 draw box | T11, T13 (rev 4: one ray host), T24 (rev 4: ground modifier, Q17) |
| R5.2–R5.4 surface typing, overrides | T6, T11, T14 |
| R5.5 selection | T12, T13 (rev 4: Shift-click on empty space, mixed selections), T14, T15a (rev 4: mixed selections) |
| R5.6–R5.9 drag, nudge, shared walls, clamp | T7, T13 |
| R5.10 copy/cut/paste, paste modes, pipeline | T7 (duplicate), T15a, T15b, with T3/T4/T8 (contexts) and T2 (modes) |
| R5.11 undo/redo coverage | T2, T11, T13, T14, T15a, T15b |
| R5.12 Inspector | T14 |
| R5.13 EnergyPlus-ready geometry: polygons, normals, vertex order, boundary conditions, partners, overlaps, kept through edits and undo/redo (rev 2) | T6 (derivation, fixtures, invariants), T7 (correct through every op, undo/redo), T11 (`surfaces()` hook), T13 (drag keeps partners), T14 (Inspector), T15a (delete, cut, paste), T17 (save/open), T18 (perf, regression), T23 (mapping note) |
| R6.1 units | T6, T21, T14 |
| R6.2 save/open | T17, T25 (rev 4: Open asks first, Q18) |
| R6.3 user preferences | T2 (state), T21, T10, T17 |
| R6.4 north angle and site (rev 2) | T2 (`Model` fields), T7 (`site.ts`, `setSiteSettings`), T17 (file), T22 (dialog and undoable command) |
| R7.1 README, owner guide, keymap README | T5, T19, T26 (rev 4: keymap README limits) |
| R7.2 FLUID_INTERFACE.md | T23 (moved from T19 in rev 2) |
| R7.3 ENERGYPLUS_INTERFACE.md (rev 2) | T23 |
| R7.4 load hand-off as time series per room per design day (rev 2) | T23 |
| A1, A2 | T6, T11, T24 (rev 4: A2 with the ground modifier) |
| A3 | T6, T14 |
| A4 | T13 |
| A5 | T12 |
| A6 | T8, T15a |
| A6.1 | T15a (in place), T15b (at cursor, adjacent, Esc) |
| A7 | T16 |
| A8 | T4, T8, T12 |
| A9 | same keys in one context are a conflict: T3 AC 5, T16 AC 2 and 7, T15b AC 6 and 9; one shortcut on two commands in different contexts is allowed and shown with both contexts: T16 AC 7 (component), T15b AC 6 and 9 (both browsers); each runs only in its own context: T4 AC 12–13, T8 AC 6 and 8, T15b AC 9; a command with no defaults keeps its context: T4 AC 13, T8 AC 8, T16 AC 7 (rev 3) |
| A10 | T9, T10, T12, T20, T21, T24 (rev 4) |
| A11 | T1, T3, T20, T5 |
| A12 | T2 (rule B), review of every PR, T19 |
| A13 | T17, T21, T10, T25 (rev 4) |
| A13.1 (rev 2) | boundary conditions shown: T14 AC 6; partners and overlaps incl. a partly shared wall: T6 AC 7, T14 AC 6; moving, resizing, deleting and undoing: T7 AC 7–9, T13 AC 3, T14 AC 7, T15a AC 8; north angle and site survive save and open: T17 AC 7 and 9, T22 AC 4; walk: T19 |
| A14 | T1, T19 |

---

## 9. Owner checks at the end of Phase 1 (not merge gates)

These go in `docs/ACCEPTANCE.md` (T19) as checklist O1. The owner runs them on the Mac in current Firefox and Chrome:

1. Draw, stack, drag, nudge, copy, paste (all three modes), undo and redo with 50 rooms loaded (`e2e/fixtures/rooms-50.solid.json`). Is there any visible lag (R4.6)?
2. Do Option and Shift shortcuts work as bound (D6)? Do the Mac delete key (Backspace) and fn+delete both delete? The defaults use Ctrl, not Cmd (owner decision Q1): do they work, and does binding a Cmd shortcut in the manager work?
3. Do middle-mouse pan, Shift+middle orbit and Ctrl+middle zoom work with the owner's mouse? In Preferences, rebind orbit to a right-button drag (for example Alt+right) and pan to Shift+left: do they work, with no context menu? Is a plain left or right click refused? (Trackpad gestures are out of scope. On a Mac, Ctrl+left click is often turned into a right click by the system, risk K10.)
4. Paste at cursor (`Ctrl+Shift+V`) and paste adjacent (`p a`): does the ghost follow smoothly, do the arrow keys, PageUp/PageDown and Tab pick the side you expect (D25), and do Enter, a click and Esc behave as expected?
5. Set SI units and a 0.5 m grid, reload: does a new project start with them? Open an older IP project: does it keep IP and its own grid (R6.3)?
6. Rev 2 (A13.1, R5.13): draw room A, a room B that shares only part of A's east wall, and a room C on top of A. Select A's east wall: does the Inspector show "Surface" and B's west wall as a partial partner with a sensible overlap size? Do A's floor, C's floor and C's roof show Ground, Surface and Outdoors? Move B away, resize A, delete B, and undo each: do the boundary conditions and partners follow every time? Is the wording clear enough to explain a partly shared wall?
7. Rev 2 (R6.4): open Project settings (`p s`), enter a north angle and your site, save the project, reload and open it: are the values there? Does one Ctrl+Z undo a settings change? Does the dialog make clear that Phase 1 stores these only for a later EnergyPlus export?
8. Rev 2 (R7.3, R7.4): read `docs/ENERGYPLUS_INTERFACE.md` and `docs/FLUID_INTERFACE.md`. Do they match your direction on loads (monthly heating and cooling design days, time series per room)? Which heating design-day option should the loads phase start with?
9. Rev 3 (R3.9, A9): open the shortcut manager (`k m`) and search by keys for ArrowLeft. Do you see both Nudge left (Global) and Side left (Paste preview), and is it clear that sharing a key across contexts is fine while the same key twice in one context is a conflict? Bind PageUp, which the paste preview uses for "above", to Nudge up as well: does PageUp nudge normally, and does it still move the ghost above during paste adjacent?
10. Rev 4 (Q17, Q18): draw a room, then start a new box on its roof, near an edge: does it stack? Hold Option (Alt) on the first press over the roof: does the box start on the ground? Make an edit, then Open a file: are you asked first, and does Cancel keep your work?
11. Rev 5 (D47, D50): select a room, type a width in the Inspector, then click the room on the canvas and press an arrow key. Does the room nudge, rather than the key going into the field? Do the same after picking a surface type in the list. Then start a paste at cursor (`Ctrl+Shift+V`) in Firefox and hold the mouse still over the canvas for a few seconds: does the ghost stay under the pointer? If it jumps or vanishes, tell the architect (K18).

---

## 10. Risks

| # | Risk | Mitigation |
| --- | --- | --- |
| K1 | Headless Firefox has no WebGL in the sandbox, and CI might differ | Firefox runs headed under `xvfb-run` everywhere (§2, D17). T1's smoke test asserts WebGL in CI and prints the renderer |
| K2 | Browsers reserve some shortcuts (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab, Ctrl+Shift+R in Firefox) and pages cannot override them | The defaults avoid them. The manager warns through `browserReserved` |
| K3 | macOS: Option changes `key`, the delete key is Backspace, and Cmd is the usual modifier | `code`-based letters (D6), Backspace bound to delete. The defaults stay on Ctrl (owner decision Q1), and users can bind Meta (Cmd) shortcuts in the manager |
| K4 | Non-QWERTY layouts: shortcuts follow physical key positions | Accepted for Phase 1. The manager shows what was captured. `navigator.keyboard.getLayoutMap()` labels can come later (Chrome only) |
| K5 | Software GL in the sandbox and CI is slower than the owner's GPU | The perf gate measures main-thread time and uses sandbox numbers. CI is report-only. The owner checks the feel (§9) |
| K6 | Float drift with the 0.3048 m grid | Rounding to 1e-6 m after every op, EPS of 0.5 mm, and unit tests with long nudge sequences |
| K7 | Overlapping room volumes are allowed and may type oddly. Paste in place creates them on purpose | Out of scope for Phase 1. A later phase may validate them. The pasted rooms are selected, so the next move separates them. Rev 2: with overlapping volumes, one surface's partner overlaps can overlap each other, so the invariants never assume they are disjoint, and a later export must resolve them before splitting (§3.13) |
| K8 | CI time grows with e2e | Target under 6 of the 10 minutes. Specs share fixtures through `__solid.run('file.open', {text})` instead of drawing through the UI each time. Revision 1 adds about four e2e specs (prefs, preferences, paste preview, more navigation); revision 2 adds two (`inspector-surfaces`, `project-settings`) and a few steps elsewhere; revision 3 adds one short spec (`shared-shortcuts`, T15b). The T15b, T10, T14 and T22 PRs report the job time |
| K9 | TypeScript 7 and typescript-eslint compatibility | D19: T1 picks the newest pair that works and records it |
| K10 | Some mouse chords never reach the page: on macOS, Ctrl+left click is usually turned into a right click (context menu); some Linux desktops take Alt+drag or Meta+drag to move windows | The defaults use only the middle button. The Preferences dialog captures what the browser actually delivers, so the user sees at once if a chord does not arrive. The owner checks it on the Mac (§9). CI under Xvfb has no window manager, so tests are not affected |
| K11 | A modal paste preview could leave the user "stuck" | The preview panel always shows the current keys, Esc (or its rebound key) always cancels, the toolbar explains why other commands are blocked, and gestures, view commands and dialog completion still work (D23; rev 5, D49) |
| K12 | Left-button gestures with modifiers (for example Shift+Left for pan) overlap with Shift-click selection | The 4 px click-versus-drag rule (§3.6): a click without movement still goes to the tool. T9 tests it |
| K13 | (rev 2) The drag preview recomputes `deriveSurfaces` on every pointer move | The derivation is O(n²) with cheap checks (about 7,400 for 50 rooms) and is memoized per `rooms` array. T6 logs its time for 50 rooms, and T18 measures it inside the drag pointermove budget. If it ever matters, the preview can skip it, because the canvas only needs types for colours |
| K14 | (rev 2) SPEC R5.13 says each surface is "stored" as a polygon; this plan derives it (D26) | The polygon, normal, boundary and partners are a pure function of the stored rooms, exposed through one model API, and cannot disagree with them. The owner can still ask for a derived block in the file (Q12) |
| K15 | (rev 2) A later export needs things Phase 1 does not model: split pieces, below-grade walls, constructions, unique EnergyPlus names | Phase 1 keeps the data the split needs (overlaps in each surface's plane, D28). T23 lists the rest as open questions for the loads phase |
| K16 | (rev 2) Spawn takes an IDF at a pinned EnergyPlus version, not epJSON (V6) | Not a Phase 1 concern. T23 records the conversion step and the version question |
| K17 | (rev 4) The `drawOnGround` default, Alt+left, may not reach the page everywhere. Some Linux desktops move windows on Alt+drag, ChromeOS turns Alt+click into a right click, and Firefox on Windows and Linux shows its menu bar when Alt is pressed and released alone | The owner's Mac is the main target, and Option+click is free there (§9 item 10). Alt is held together with a click, not alone; T24 AC 6 checks that the next key still reaches the app. Users elsewhere rebind it in Preferences, which shows what the browser delivers (K10). The sandbox probe ran without a window manager, so it cannot show desktop effects |
| K18 | (rev 5) In Firefox under xvfb, the cursor tracker was seen cleared while the pointer stayed over the canvas, most likely by a spurious `pointerleave` (PR #35). This is unproven. If real users hit it, the paste ghost and the draw preview would lose the cursor until the next mouse move | The next pointer move restores the cursor, so the effect cannot outlast a still mouse. e2e polls and moves the mouse again (§3.7, D48). No spike for now (D50). The owner checks it on the Mac (§9 item 11), and a sighting there opens a spike task |
| K19 | (rev 5) Preferences stored before T24 lose `drawOnGround` when a camera override already uses `Alt+Left` (D46) | The status bar names the conflict, and the Preferences dialog shows "Draw box on the ground" unbound until the user picks a chord. The app is not released, so few stored records exist |

---

## 11. Owner decisions (2026-12-08) and remaining open questions

The owner answered Q1–Q7 on 2026-12-08 (Spec amendment 1, PR #3). They are recorded here and applied throughout this revision. Spec amendment 2 (PR #4, also 2026-12-08) added R5.13, R6.4, R7.3, R7.4 and A13.1; revision 2 applies it, and Q12–Q15 were the questions it left open. On 2026-12-08 the owner also approved revision 2 (PR #7) and **approved Q8–Q15 as defaulted**, and decided **Q16** (the context of a command with no defaults) together with Spec amendment 3 (PR #9), which revision 3 applies.

| # | Question | Owner decision | Where it is applied |
| --- | --- | --- | --- |
| Q1 | On macOS, should Cmd mirror Ctrl in the default shortcuts? | **No.** The defaults use Ctrl. Users can bind Cmd (Meta) shortcuts themselves | §3.3, §3.4, K3, §9 item 2 |
| Q2 | Arrow keys on a selected surface | **Up/Right push out, Down/Left pull in**, reassignable like every binding | D11, §3.4 |
| Q3 | Are pan, orbit and zoom commands? | **No.** They are mouse gestures, bound in user preferences (any modifiers + left, right or middle drag; plain left/right cannot be assigned; conflicts shown), not in the shortcut manager. Discrete view actions are commands (SPEC R4.4) | §3.2, §3.6, §3.9, D21, T20, T21, T9, T10, T16 |
| Q4 | Paste behaviour | **`Ctrl+V` = paste in place, `Ctrl+Shift+V` = paste at cursor (ghost until a click, Esc cancels), plus paste adjacent (side by arrows, PageUp/PageDown or a cycle key; Enter or click confirms; Esc cancels).** One pipeline with pluggable strategies, a versioned clipboard format, and preview keys as reassignable bindings (SPEC R5.10) | §3.4, §3.10, D12, D13, D22, D23, D25, T15a, T15b |
| Q5 | Where are units, grid size and snap kept? | **In the project file and as persistent user preferences.** New projects start from the preferences; opened projects use their own values (SPEC R6.3) | §3.8, §3.11, D14, D24, T21, T10, T17 |
| Q6 | Copy, cut and delete with only surfaces selected | **Do nothing** | §3.10, T15a |
| Q7 | npm publishing | **Not in Phase 1.** `packages/keymap` stays publish-ready: no dependencies, and the standalone check stays | §3.3, §3.7, T5, T20 |
| Q8 | When the user changes units, grid or snap in an **opened** project, should that also update the preferences for new projects? | **Yes**, as defaulted (approved 2026-12-08): every explicit change writes both. Only opening a file leaves the preferences alone | D24, §3.11, T21, T17 |
| Q9 | Default key for paste adjacent (SPEC gives none), and its side mapping | **`p a`; Up/Down = north/south, Right/Left = east/west, PageUp/PageDown = above/below, Tab/Shift+Tab cycle**, as defaulted (approved 2026-12-08) | §3.4, D25, T15b |
| Q10 | During a paste preview, should other shortcuts (for example undo) still work? | **No**, as defaulted (approved 2026-12-08). The preview keys, the mouse gestures, the view commands and dialog completion work (rev 5, D49: `keymap.apply` and `dialog.close`, which change no model; the shortcut manager itself does not open during a preview). Every other command says "Finish or cancel the paste first" until the paste is placed or cancelled | D22, D23, D49, T8, T15b |
| Q11 | Zoom has no drag default in SPEC | **`Ctrl+Middle` drag**, as defaulted (approved 2026-12-08). The wheel always zooms as well | §3.9, T21, T9 |
| Q12 | (rev 2) Should the project file also carry the derived surfaces (polygons, boundary conditions, partners, overlaps), for example for external tools? | **No**, as defaulted (approved 2026-12-08). The file holds the rooms; everything derived is recomputed on Open, so it cannot disagree with them. A read-only derived block could be added later without a schema break | D26, §3.8, K14, T17 |
| Q13 | (rev 2) A room with a negative base elevation (below grade): what are its boundary conditions? SPEC defines `ground` only for a floor at base 0 | **Its floor is `ground` when nothing is below it; its walls stay `outdoors` or `surface` in Phase 1**, as defaulted (approved 2026-12-08). A partly buried wall would need splitting | D30, §3.13 (ST4), T6 |
| Q14 | (rev 2) How should site and north angle be edited? SPEC says "a project settings panel" | **A modal Project settings dialog** (`p s`, toolbar), with one Save = one undo step, as defaulted (approved 2026-12-08) | D32, §3.14, T22 |
| Q15 | (rev 2) Which direction does `northAngle` measure? SPEC gives only "degrees, default 0" | **EnergyPlus's Building North Axis**: clockwise from true north to the model's +y, as defaulted (approved 2026-12-08), so a later export copies it unchanged | V4, D31, §3.14, T23 |
| Q16 | (rev 3; raised in the T3 assessment, PR #8) Where does a command's keyboard context come from when the command has no default shortcut? T3 takes it from the default bindings, so such a command would land in `global` when the user binds it | **The context is command metadata** (`keyContext`), and `BindingTable` takes an optional command → context map, as the architect recommended (owner, 2026-12-08; also SPEC R3.9, Spec amendment 3). T4 adds the map, and T8 passes it in from the registry. T3 does not change | §3.3, D34, T4, T5, T8, T16 |
| Q17 | (rev 4; from the T11 and T12 assessments) A first draw-box press on a roof edge stacks a new room, because edges are inclusive. How does the user start a box on the ground right next to a room? | **C (2026-12-09, raymaker27): keep inclusive roof edges, and holding a modifier on the first press draws on the ground.** The modifier is Alt by default and is a Preferences entry under the gesture rules (D39) | §3.6, §3.9, D39, D40, K17, T13, T24 |
| Q18 | (rev 4; from the T17 assessment) Should Open ask before it discards unsaved changes, as New does? | **Yes (2026-12-09, raymaker27).** It asks "Discard the changes to the current project?" after a file is chosen and read, and before it loads. Cancel changes nothing | §3.8, D41, T25 |
| Q19 | (rev 5; from the T24 assessment, PR #33) Preferences stored before T24 may bind a camera gesture to `Alt+Left`, which is now the `drawOnGround` default. T21's load rule then drops **every** gesture override. Should the load (a) drop only the default `drawOnGround` chord and keep the user's overrides, or (b) keep the current behaviour? | **(a) (2026-12-10, raymaker27, "Recommendations approved").** When a load conflict involves only the *default* `drawOnGround` chord, `drawOnGround` loads unbound, the user's overrides stay, and the status bar says so. Every other conflict keeps the T21 rule | §3.11, D46, K19, T27 |

**Revision 5 follow-up record (2026-12-10).** Each item the plan card t_3769baf8 asked about, and where it went:

| # | Item | Outcome | Where |
| --- | --- | --- | --- |
| 1 | Preferences stored before T24 (T24 assessment, PR #33, comment 7600411176) | Owner chose (a) (Q19). New task T27, before T19 | Q19, D46, §3.11, K19, T27 |
| 2 | Test-only flake fix outside the plan (PR #35, merged at 5bf4672, owner-approved) | Recorded. Its poll pattern is now a §3.7 rule for every e2e canvas read | §3.7, D48 |
| 3a | T15b DN1: owner lists | T15b added after the fact to `src/main.tsx` and `src/canvas/tools/drawBox.ts` | §4 rule A |
| 3b | T15b DN2: "view commands and dialog completion" | Reworded | §3.10, Q10, K11, D49 |
| 3c | T15b n5 (unit test: draw box Esc yields to a paste preview) and n6 (`registerStrategy(s as never)` typing) | Assigned to T28, with R1 (orbit-only check) and R2 (task-doc wording) from the same assessment. n2 and n3 declined | T28, D50 |
| 4 | T14 design note D3: focus stays in a text field after a canvas click | A task, not a documented limit: a canvas press blurs a focused element outside the viewport | §3.6, D47, T28, §9 item 11 |
| 5 | PR #35 design note: possible spurious Firefox `pointerleave` | Spike declined. It is unproven, was seen only under xvfb with no window manager, and its worst effect (the ghost or draw preview losing the cursor) ends at the next mouse move. The owner watches for it (§9 item 11); a sighting opens a spike | D50, K18 |
| 6a | T13 assessment: D38 closure | Recorded in D38: a partner set moves once per run, in the direction of its first selected surface. Built in T13 | D38 |
| 6b | T13 assessment: `surface.push` argument shape | Recorded as built: `{ roomId, face, distance }` | §3.2, §3.6 |
| 6c | T13 N3: selection highlight during a drag preview | Checked on `main` 5bf4672: T15b did not change it. Declined as a known limit that T19 documents. `sceneSync.ts` belongs to T18, which is in flight | D50, T19 |
| 6d | T24 assessment: only AC4 guards the camera-only gesture lookup | No change needed: T15b kept AC4 green and did not bring back `gestureTable(...).gestureFor` in `Viewport.tsx`. T28 edits `Viewport.tsx` again, so it must keep T24's AC3 and AC4 green | T28 |
| 7 | T19 dependencies; T18 | T19 now also depends on T27 and T28. T18's section does not change | §1, T19 |

**Remaining open questions (rev 5):** none. Revision 5 records Q19 (owner, 2026-12-10) and makes the other rev 5 choices itself (D46–D50). Two of them change behaviour the owner may want to check in review: a press on the canvas now takes the keyboard focus away from a text field or a list outside the canvas (D47), and an open dialog can still be finished or closed during a paste preview, as the code already allows (D49). The Firefox `pointerleave` spike is declined, and §9 item 11 asks the owner to watch for its symptom instead (D50).

**Revision 4 open questions:** none blocks T13. Revision 3 raised no new question. Revision 4 records Q17 and Q18 (owner, 2026-12-09) and makes the other rev 4 choices itself (D36–D45). Three of them change behaviour the owner may want to check in review: a paste preview now cancels a press in progress instead of letting it finish (D36 n2); with rooms and surfaces both selected, the arrow keys move only the rooms (D38); and Alt is the default ground modifier (D39, K17).


---

# Phase 2: editing fixes

**Status:** Phase 2 revision 1 (architect), for owner review
**Date:** 2026-12-14
**Inputs:** `SPEC.md` "# Phase 2: editing fixes" (P2.1 to P2.8, merged in PR #42 at `953d39a`), the superseded Phase 1 rules R5.5 (clicks) and R5.7 (snapping), `docs/ACCEPTANCE.md` section 4 (the owner's Mac walk-through, O1 to O11), `docs/OWNER_GUIDE.md`, and the Phase 1 plan above (revisions 1 to 5). Phase 1 is preserved on `release/v1` (`445ac62`).

The Phase 1 part above is history. Its tasks are not rewritten. Where Phase 2 changes a Phase 1 rule, a Phase 2 decision below says so, and the Phase 2 rule wins.

## P2-§1 Task overview

Phase 2 has nine tasks, T29 to T37. They run in six steps. A step starts when every task of the step before it is merged. At most two tasks run at once, and two tasks in the same step never edit the same file (P2-§4).

| Step | Task | Requirement | Parallel with |
| --- | --- | --- | --- |
| 0 | T29 Shared e2e helpers and test probes | groundwork for P2-8 | none |
| 1 | T30 Room-first selection and Esc steps up | P2-R1, P2-1, P2-2 | T31 |
| 1 | T31 Generic surface names | P2-R5, P2-6 | T30 |
| 2 | T32 Grid lines: nudge, drag and Snap selection to grid | P2-R6, P2-7 | T33 |
| 2 | T33 Orthographic projection and its preference | P2-R3, P2-4 | T32 |
| 3 | T34 Room drag in straight-on views | P2-R2, P2-3 | T35 |
| 3 | T35 Parts of a partly shared surface | P2-R4.1, .2, .4, P2-5 | T34 |
| 4 | T36 Part hover highlight | P2-R4.3 | none |
| 5 | T37 Owner guide and Phase 2 acceptance | P2-R7, P2-8 | none |

**Owner approval before merge:** only T37 (P2-§8). Every other task merges on a green exact-head `ci` job, as in Phase 1 (§4 rule F).

**Numbering (D51).** Tasks continue from T29, decisions from D51, questions from Q20 and known limits from K20. A `P2-` task prefix would read like SPEC's acceptance ids (P2-1 to P2-8), so it is not used. Section numbers in this part carry a `P2-§` prefix so they do not clash with Phase 1's §1 to §11.

**Backlog card t_11635abb (T5 keymap follow-ups): fully done, nothing goes into Phase 2.** Items 1 to 5 were fixed by T26 (PR #31, merged at `57f9b7f`). Item 6 was declined (D45). I checked `main` at `953d39a`: the keymap README documents iframes as not observed, and it documents the element-scoped attach limit for a host moved between nested shadow roots. The card can be archived.

## P2-§2 Architecture changes

Phase 2 adds no new layer. Every change fits the Phase 1 parts: the command registry and store (§3.2), the keymap (§3.3), the model and its derived surfaces (§3.5, §3.13), the canvas (§3.6) and preferences (§3.11).

**Data flow is unchanged.** A user action runs a command through the registry (A12). An editing command changes the model in one `transact` and adds one undo step. Surfaces, partners and boundary conditions are still derived from the rooms after every change (R5.3, R5.13). Nothing new is stored in the project file. The only new stored value is the projection preference (D62).

**New modules (all pure unless noted):**

| Module | Task | What it does |
| --- | --- | --- |
| `src/features/selection/clickRule.ts` | T30 | `clickResult(selection, hit, shift)`: the P2-R1 table (D52) |
| `src/model/names.ts` | T31 | `surfaceName(room, face, effectiveType)` and `surfaceOrdinal`: the generic names (D55) |
| `src/model/gridSnap.ts` | T32 | `isOnGrid`, `nextGridLine`, `nearestGridLine`, `snapGroupDelta`: the grid-line rules (D56, D57) |
| `src/features/gridSnap/commands.ts` | T32 | `selection.snapToGrid` (D58) |
| `src/canvas/straightOn.ts` | T34 | `straightOnAxis(direction)`: which axis the view looks along, or none (D59) |
| `src/canvas/tools/roomDrag.ts` | T34 | the room drag state machine, used by the select tool (D60) |
| `src/model/parts.ts` | T35 | `surfaceParts(surface, set)`: the parts of a surface from its stored overlaps (D64) |
| `src/canvas/partHighlight.ts` | T36 | transient hover overlay, not in the store (D65) |
| `src/testing/probes.ts` | T29 | `registerProbe(name, fn)`, read through `__solid.probe(name, ...args)` (D66) |
| `e2e/helpers/canvas.ts`, `e2e/helpers/names.ts` | T29 | shared e2e helpers (D66) |

**New commands (all in the shortcut manager, all through the registry):**

| Command id | Task | Args | Undo | Default keys |
| --- | --- | --- | --- | --- |
| `selection.pick` | T30 | `{ roomId, face, shift }` | no (selection only, as Phase 1) | none (the canvas click runs it) |
| `selection.stepUp` | T30 | none | no | `Escape` (moved from `selection.clear`, D53) |
| `selection.snapToGrid` | T32 | none | one step | `Ctrl+Shift+G` (D63) |
| `view.toggleProjection` | T33 | none | no (a preference) | `Ctrl+Shift+O` (D63) |
| `room.move` | T34 | `{ roomIds, dx, dy, dz }` (metres) | one step | none (the room drag runs it) |

Changed commands: the eight nudge commands (T32, D56), `prefs.apply` gains the `projection` key (T33), `selection.clear` loses its default key (T30, D53). Command ids are not renamed, so saved key overrides keep working.

## P2-§3 Decisions

Each decision has its reason. Decisions that change behaviour the owner sees are marked **(user-visible)**.

**D51. Numbering.** See P2-§1.

**D52. The click level is derived from the selection; there is no new state (user-visible).** A room's level is *room* when the selection holds a room item for it, *surface* when it holds one or more surface items of it, and *none* otherwise. The Phase 1 `SelectionItem` union already holds both kinds, so the level needs no new field. Undo is unchanged: history already stores the selection before and after each edit (§3.2), and selection changes alone are still not undo steps. A plain click on a surface of room R gives:
| R's level | Click | Shift-click |
| --- | --- | --- |
| none | select room R only | add room R |
| room | select that surface only (P2-R1.2) | remove room R (P2-R1.4) |
| surface | select that surface only | add or remove that surface; when R's last surface goes, R is unselected |
A click on empty space clears the selection (unchanged). A plain click on another room's surface replaces the selection with that room. The rule lives in one pure function, `clickResult`, which `selection.pick` calls. The select tool calls `selection.pick` instead of `selection.selectSurface`. The Inspector rows still call `selection.selectSurface` (P2-R1.5), and `s r` and `Ctrl+A` are unchanged (P2-R1.6). *Reason:* one source of truth, no store or history change, and undo keeps working without new code. Shift-click on a room-level room removes the room, because P2-R1.4 says so for a selected room; Q20 asks the owner to confirm.

**D53. Esc steps up (P2-R1.8, user-visible).** A new command `selection.stepUp` gets `Escape`. With surfaces selected, it selects their rooms (each room once, and rooms already selected stay). With only rooms selected, it clears. With nothing selected, it does nothing. `selection.clear` keeps its id and stays in the manager with no default key. Contexts are unchanged: during a drag, a draw or a paste preview, Esc still belongs to them first. *Reason:* moving the key, not changing what `selection.clear` does, keeps every saved override and every API caller of `selection.clear` correct.

**D54. A canvas click commits an Inspector field first (P2-R1.7, P2-2).** The mechanism exists: T28 (D47) blurs a focused element outside the viewport at the very start of the canvas `pointerdown` handler. The field's blur runs its commit command synchronously, and the select tool then hit-tests against the new model. T30 proves the order with tests (P2-2) and changes `Viewport.tsx` only if a test shows the order is wrong. *Reason:* the O11 report shows the commit already happens; what the owner saw was the Phase 1 click rule picking a surface. P2-R1.2 now defines that result.

**D55. Generic surface names and their order (P2-R5, user-visible).** A name is a word plus a number per room.
- Word: the bottom is **Floor**. Walls are **Wall**. The top is **Ceiling** when its effective type is `ceiling` and **Roof** otherwise, so retyping changes the word, never the number.
- Number: the position of the surface among the room's surfaces of the same role, in the room's stored surface order. For Phase 1 box rooms that order is fixed by the face key: Floor 1 (bottom), Roof or Ceiling 1 (top), and walls counter-clockwise seen from above, starting at the room's stored corner `(x, y)`: **Wall 1** = south face (−y, the wall the Front view looks at), **Wall 2** = east (+x), **Wall 3** = north (+y), **Wall 4** = west (−x).
- The name is computed, never stored. Ids (`roomId:face`) and the project file do not change (P2-R5.4).
- *Reason:* a function of the face key alone cannot change on move, resize, retype or undo. Counter-clockwise from the first stored corner is the EnergyPlus vertex convention, and it is how a later polygon room numbers its walls: wall *i* is the edge from stored vertex *i* to vertex *i*+1, so "Wall 1 … Wall n" extends without renumbering old rooms. Rooms with several floors or roofs later number them in their stored order the same way (P2.8).
- Compass words stay only where they name a real direction, not a surface: the site's north angle and longitude in Project settings. Paste side labels become axis words (Q23).

**D56. Grid lines for nudges (P2-R6.1, user-visible).** A coordinate is *on the grid* when it is within 1e-6 m of a whole multiple of the grid size. 1e-6 m is the rounding the model already uses (`round6`, `snapValue`), so a value the app wrote is never seen as off-grid. With snapping on:
- A nudge moves the surface plane (or, for rooms, the group's lowest corner, D57) to the next grid line strictly beyond it in the nudge direction. On the grid, that is one full step. Off the grid, it is the first line, less than one step away.
- Shift+arrow moves to the tenth line in that direction, counting the first line as the first.
- A surface nudge goes through `pushFace`, so its partner set moves with it (R5.8) and the R5.9 clamp still applies.
- With snapping off, nudges move exactly one (or ten) grid steps from where they are, as in Phase 1.
The arrow-to-direction mapping is unchanged (R5.7's directions still hold; only its snapping part is superseded). Surface drags already snap to absolute grid lines in Phase 1 (`snapPushDistance`); T32 keeps that and adds a test for it. Drawing is unchanged (P2-R6.3). *Reason:* the owner asked for an easy way back onto the grid (O1); "next line" does that on the first press and is the same as Phase 1 when already on the grid.

**D57. A room move snaps the group's lowest corner (P2-R6.1, user-visible).** For a room drag or a room nudge, take the lowest coordinate over all moved rooms on each moved axis (smallest `x`, `y` or `base`). That corner snaps to a grid line; every moved room gets the same delta. Sizes never change. With one room this is exactly SPEC's "the room's corner with the smallest coordinate". *Reason:* moving several rooms by one delta keeps their layout and their shared walls (R5.8). Snapping each room separately could pull rooms that touch apart. Q21 asks the owner to confirm.

**D58. Snap selection to grid (P2-R6.2).** `selection.snapToGrid` is one `transact`, so one undo step, and adds no step when nothing moves.
- Rooms selected: each face of each selected room goes to its nearest grid line through `pushFace`. If a room's two faces on one axis would land on the same line, the upper face goes one grid step above the lower one (never a zero size).
- Surfaces selected (and no rooms): each selected surface goes to its nearest grid line through `pushFace`.
- `pushFace` moves the whole partner set, so a shared wall moves in both rooms (R5.8). Rounding depends only on the coordinate, so faces that shared a plane before still share one after.
- If the R5.9 clamp stops a face short because an unselected partner room would go below one grid step, that face stays where the clamp leaves it, and the status bar says which room stopped it (Q25).
- It works whether or not snapping is on, because it is an explicit command (Q30). Mixed selections follow D38: if any room is selected, only the rooms snap.
*Reason:* reusing `pushFace` gives R5.8 and R5.9 for free and keeps the §3.13 invariants.

**D59. Straight-on tolerance: 1 degree.** A view is straight-on when the angle between the view direction and the nearest world axis is at most 1°. The nearest axis picks the drag plane: looking along z (top, bottom) moves in x/y, along y (front, back) in x/z, along x (left, right) in y/z. The camera's roll does not matter. *Reason:* the orbit cube and the view commands land exactly on an axis, so the tolerance only has to absorb float noise and a tiny accidental orbit; at 1° the off-axis tilt is barely visible, and the drag still moves exactly in the axis plane because the view-axis component of the move is set to zero.

**D60. Room drag: hit-test, plane and commit (P2-R2, user-visible).**
- A press starts a possible room drag only when the nearest hit under the pointer (the one `rayAt` helper, D40) is a surface of a room at *room* level (D52). A room at surface level keeps the Phase 1 surface drag on a selected surface (R5.6, D38), in every view. A press on an unselected room never drags; the first click selects it (Q22).
- Until the pointer moves past `DRAG_THRESHOLD_PX` (4 px), the press is a click and `selection.pick` runs on release.
- Past the threshold in a straight-on view: the drag plane goes through the pressed hit point, perpendicular to the view axis. Each move intersects the pointer ray with that plane. The raw delta is that point minus the start point, with the view-axis part set to zero. With snapping on, D57 turns it into a grid delta. All room-level selected rooms move together.
- The preview uses the same no-history preview path as T13's surface drag. Release commits one `room.move { roomIds, dx, dy, dz }`, which is one undo step. Esc during the drag restores the rooms and adds no step. `room.move` applies the same base-elevation rules as `room.setBaseElevation` (below-grade rooms are allowed, Q13).
- Past the threshold in any other view: nothing moves, and the status bar says once per drag "Rooms move only in a straight-on view (use the orbit cube or a view command)." On release no selection change happens.
- Rooms may end up overlapping (P2-R2.5). Adjacency then follows the geometry, as for any change (P2-R2.6).
*Reason:* a plane perpendicular to the view axis gives the in-plane move the owner asked for (O1) and works the same in both projections, because the ray is never parallel to that plane.

**D61. Orthographic camera, picking and zoom (P2-R3).** One `CameraController` keeps its Phase 1 state (target, direction, distance, pivot). The projection only changes how `apply` builds the three.js camera.
- The renderer holds a `PerspectiveCamera` and an `OrthographicCamera` and exposes `activeCamera`. Code that takes a camera takes the three.js `Camera` type, not `PerspectiveCamera`.
- Ortho frustum: half-height = `distance × tan(FOV/2)`, half-width = half-height × aspect. So the plane through the target looks the same size in both projections, and the toggle does not jump. The toggle is instant (Q27).
- Ortho camera position: target − direction × `ORTHO_STANDOFF` (2000 m, the maximum distance), with near 1 m and far 4000 m. *Reason:* nothing in the model is ever clipped in front of the camera.
- Picking: every ray comes from the one `rayAt(x, y)` helper (D40), which uses `Raycaster.setFromCamera(ndc, activeCamera)`. `groundPointAt`, the draw tool, the paste ghost, the room drag and the hook's screen points all use it. The nearest-hit rule is unchanged.
- Pan: world units per pixel are `2 × half-height / viewport height`, the same number perspective already uses at the target, so pan code does not change.
- Zoom to cursor: `zoomAt(factor, anchor)` keeps its formula. In ortho, the distance change scales the frustum, and moving the target toward the anchor by the same factor (within the view plane) keeps the point under the cursor still. The wheel zooms with or without Ctrl, and Ctrl+middle drag zooms (owner decision, P2-R7.4; no code change).
- Zoom extents and orbit to selection: in ortho, the distance is chosen so the 8 corners of the bounds, projected onto the view plane, fit the frustum in both width and height with the Phase 1 margin.
- The orbit cube keeps its own small perspective camera in both modes. The ground grid's fade uses the controller's distance, not the camera position, so it looks the same in ortho (T33 checks this).
*Reason:* one controller and one ray helper mean every Phase 1 navigation and picking path works in ortho without a second copy.

**D62. The projection preference (P2-R3.3, P2.5).** `solid-prefs` stays version 1 and gains an optional key `projection: "perspective" | "orthographic"`.
- Migration: a new `migratePrefs(raw)` step, run inside `parsePrefs` before the field checks, fills a missing `projection` with `"perspective"`. A Phase 1 record has no such key, so it loads with every other value unchanged and with no problem message.
- An invalid value gives `"perspective"` and one problem message, like the other fields.
- Loading still never writes the record (T27). The first preference change writes the key.
- `release/v1` ignores keys it does not know (its `parsePrefs` reads only `units`, `gridSize`, `snap`, `gestures`), so going back to Phase 1 loses nothing.
- *Reason:* an additive optional key is safe in both directions. A version bump would make `release/v1` show all defaults ("saved by a newer version"). The projection is a preference, not part of the project file (P2-R3.3).

**D63. Default bindings (user-visible).** `view.toggleProjection` = `Ctrl+Shift+O` ("O" for orthographic). `selection.snapToGrid` = `Ctrl+Shift+G` ("G" for grid). Checks:
- Existing defaults: Phase 1 uses Ctrl+A, C, O, S, V, X, Y, Z, Ctrl+Shift+V, Ctrl+Shift+Z, Alt+N, single keys and `g s`, `k m`, `o p`, `p a`, `p s`, `s r`, `u t`, `v …`. Neither chord is used, and a chord does not clash with the `g s` sequence.
- Browser-reserved: neither is in the keymap's `RESERVED` list (`packages/keymap/src/conflicts.ts`). On Windows and Linux, Chrome and Firefox use Ctrl+Shift+O for the bookmarks manager and Ctrl+Shift+G for "find previous"; both can be cancelled by the page, and the app takes them only while the page has focus, as it already does for Ctrl+S and Ctrl+O.
- macOS: Ctrl means the Control key and Cmd does not mirror it (D6, Q1). Control+Shift+O and Control+Shift+G have no macOS or Mac-browser use. Cmd shortcuts are available only by binding them in the manager (P2-R7.2).
- T32 and T33 each add a test that the default table has no conflict and no reserved chord (the Phase 1 A9 check), and that the new defaults are exactly these.
*Reason:* Ctrl chords match Phase 1's editing commands and avoid adding more two-key sequences to remember. Q31 asks the owner to confirm the keys.

**D64. Parts are derived from the stored overlaps, display only (P2-R4).** `surfaceParts(surface, set)` returns one part per partner and the exposed remainder.
- A partner part: boundary *Surface*, the partner room's name and its surface's generic name (D55), and `partner.area`, read from the derived `Partner.overlap` polygon (R5.13). Nothing is computed twice.
- The exposed part: area = surface area − the area of the union of the partner overlaps. The overlaps are axis-aligned rectangles in the face plane, so the union is computed exactly by coordinate compression in the plane's (u, v) axes. The boundary is the one the surface would have with no partners (*Ground* for a floor at or below base 0, *Outdoors* otherwise, as `deriveSurfaces` does today). T35 moves that rule out of `deriveSurfaces` into an exported `exposedBoundary(room, face)` helper, with no change in behaviour. An exposed area below 1e-6 m² is not shown.
- A fully shared or fully exposed surface shows one part (P2-R4.1).
- When partner overlaps overlap each other (rooms overlap, which P2-R2.5 allows), each partner part keeps its own area, the exposed part still uses the union, and the list shows "Parts overlap because rooms overlap" instead of the sum check (Q24).
- The model still keeps one surface with one type (R5.4). Parts are never stored, never in the file, and never split a surface.
*Reason:* using the stored overlaps keeps one source of truth with the boundary conditions. P2.8's overlap error and 0.5 mm tolerance can later use the same union code. Polygon surfaces later need a polygon union; runtime dependencies stay react, react-dom and three (§4 rule I), so that comes with the polygon rooms, not now.

**D65. The hover highlight is transient (P2-R4.3).** Hovering a part row sets a highlight in `src/canvas/partHighlight.ts`, a small observable like `cameraController.onChange`. It is not in the store, not in history and not in the file. The overlay draws the part's rectangles (from D64) a few millimetres in front of the surface, in both projections. *Reason:* it keeps store and history out of Phase 2, and the feature can be removed alone if the owner strikes it.

**D66. Test plumbing: probes and shared helpers.** T29 adds `__solid.probe(name, ...args)` and `registerProbe(name, fn)` in `src/testing/probes.ts`, with the same gating as the Phase 1 hook. Later tasks register probes from their own modules (`roomDrag`, `partHighlight`, `straightOn`) and never edit `src/testing/hook.ts`. T29 also adds `__solid.screenOf(point)` (a world point to a page pixel, through `activeCamera`). T29 creates `e2e/helpers/canvas.ts` and `e2e/helpers/names.ts` and moves the Phase 1 specs onto them (T29 build). After T29, `e2e/helpers/canvas.ts` is frozen for Phase 2; a task that needs another helper puts it in its own spec file or in a new `e2e/helpers/<topic>.ts` it owns. *Reason:* the hook and the helpers are hotspots; this way no Phase 2 pair shares them.

**D67. Toolbar state.** The `toolbar` field of a command gains optional `label(state)` and `pressed(state)`. `Toolbar.tsx` shows the label and sets `aria-pressed`. The projection button reads "Perspective" or "Orthographic". *Reason:* P2-R3.1 asks for a control that shows the current projection, and the registry stays the only source of toolbar entries (R2.2).

**D68. Scope rules for Phase 2 (reviewers accept these).**
1. Tester-added tests may live beside the module under test as `*.tester.test.ts` / `*.tester.test.tsx`, and as `e2e/*.tester.spec.ts`. Tester evidence (reports, screenshots, logs) goes under `docs/tasks/<card-id>/`. Neither is scope creep.
2. A developer may change a Phase 1 test, including a Phase 1 `*.tester.*` file, only where Phase 2 supersedes the behaviour it checks (R5.5 clicks, R5.7 snapping, compass names, Esc). The PR lists each such change with the P2 id that supersedes it.
3. Implementing tasks do not edit `docs/OWNER_GUIDE.md`, `docs/ACCEPTANCE.md` or `README.md`. Each writes `docs/tasks/<card-id>/GUIDE_NOTES.md` with what the guide must say; T37 collects them.
4. Phase 1 rules still hold (§4 rules A to I), including rule G for fixtures and rule I for runtime dependencies.

**D69. Superseded Phase 1 acceptance criteria.** T12's "a click selects a surface" criteria are superseded by T30 (P2-R1). T13's "nudge moves by whole steps from where it is" criteria with snapping on are superseded by T32 (P2-R6). The Phase 1 text above is not edited; this list is the record.

**D70. Owner approval.** Only T37 needs the owner's eyes on the Mac (P2-§8). Every behaviour in T29 to T36 is checked by unit and e2e tests in CI and in the sandbox. What the tests cannot judge (how the drag and the ortho view *feel*, and the Mac key wording) is collected in the T37 owner checklist so the owner walks it once. The prefs change (D62) is additive and loads Phase 1 records unchanged, so it does not need a separate gate.

## P2-§4 Hotspots and file ownership

No two tasks in the same step edit the same file. These are the shared files and who edits them:

| Hotspot | Tasks that edit it (step) | Rule |
| --- | --- | --- |
| select tool `src/canvas/tools/select.ts` | T30 (1), T34 (3) | Never in the same step. T31, T32, T33, T35, T36 do not touch it. |
| `src/canvas/pointer.ts`, `src/canvas/picking.ts` | T33 (2), T34 (3) | T33 changes camera types and `rayAt`; T34 only adds the room drag press. |
| store and history `src/core/store.ts`, `src/core/history.ts` | none planned | Phase 2 needs no store or history change (D52, D65). A task that finds it must change them flags `hotspot:` on its card; its step partner never touches them. |
| `src/core/state.ts` | T33 (2) | Only the `UserPrefs` type and default (D62). |
| Inspector `src/ui/Inspector.tsx`, `src/ui/inspector/**` | T31 (1), T35 (3), T36 (4) | T30, T32, T33 and T34 do not touch the Inspector. T31 must not edit `src/ui/inspector/Field.tsx` (T30 may need it for D54). |
| `src/canvas/Viewport.tsx` | T30 (1, only if D54 needs a fix), T33 (2) | |
| `src/canvas/sceneSync.ts`, `src/canvas/renderer.ts` | T33 (2), T36 (4) | |
| `src/features/selection/**` | T30 (1) | T32's command lives in `src/features/gridSnap/` so it does not touch this folder. |
| `src/model/ops.ts`, `src/model/surfaces.ts` | T32 (2, `ops.ts` only if a helper must move), T35 (3, `surfaces.ts`: extract `exposedBoundary`) | |
| `src/model/p2.random.test.ts` (new) | T32 (2) creates, T34 (3) extends | |
| test hook `src/testing/hook.ts` | T29 (0) only | Later tasks use probes (D66). |
| shared e2e helpers `e2e/helpers/canvas.ts` | T29 (0) only | Frozen after T29 (D66). |
| `e2e/helpers/names.ts` | T29 (0) creates, T31 (1) tightens | T30 does not edit it. |
| Phase 1 e2e specs with compass text (`clipboard`, `draw`, `edit-surface`, `file`, `focus`, `inspector`, `perf`, with their `.tester` files) | T29 (0) moves name assertions to `e2e/helpers/names.ts`; T31 (1) only if one remains | T30 does not edit these files, except `focus.spec.ts` for P2-2 if needed, which T31 then does not edit. |
| Phase 1 e2e specs that click to select (`selection`, `keyboard`, and the others listed in T29) | T29 (0) moves surface clicks to `pickSurface`; T30 (1) edits only `selection*.spec.ts` and `keyboard*.spec.ts` | |
| owner guide `docs/OWNER_GUIDE.md`, `docs/ACCEPTANCE.md`, `README.md` | T37 (5) only | D68.3 |

## P2-§5 Testing and CI

**What CI runs.** The one `ci` job, unchanged: `npm ci`, typecheck, lint, the unit tests (`npm test`, which includes `packages/keymap`'s own tests), build, `check:keymap`, e2e in Firefox (headed under xvfb) and e2e in Chrome. It runs on pull requests only, and skips docs-only changes. Phase 2 does not touch the workflow.

**CI time (risk R-P2-1, Q26).** Recent `ci` runs take 6 to 7.5 minutes (the last four green runs took 6.3, 7.5, 6.1 and 6.8 minutes) against the 10-minute timeout (the owner raised it to 15 minutes on 2026-12-15, see Q26). Each Phase 2 task adds at most one new e2e spec file of about ten tests and reuses one page load per `describe` where it can. Each developer handoff reports the `ci` run time. If a run passes 13 minutes, the next task first moves pure-logic e2e checks to unit tests, and the PM raises the timeout question with the owner before more e2e is added.

**How the tester checks real-browser behaviour.** In a fresh scratch copy under `$HOME`, never `/tmp` (§3.7), with the Playwright config as on `main` (preview server on port 4173). Firefox runs headed under `xvfb-run -a`; Chromium runs in the `chromium` project. Canvas reads follow the §3.7 poll rule (D48).
- **Orthographic picking:** in ortho, for each of the six named views and one oblique view, the tester clicks at `__solid.screenPoint(roomId, face)` (which uses `activeCamera`) and checks the selection; one case has a nearer room in front, so the nearest hit must win. The tester also checks that zoom to cursor keeps the world point under the cursor within 1 px, and that zoom extents keeps all 8 corners on screen, in both projections. One screenshot per projection goes to `docs/tasks/<card-id>/` as evidence; CI does not compare screenshots (the sandbox's Chromium headless shell is unreliable in screenshot-heavy runs).
- **Room drag:** `page.mouse` down, several moves and up at `__solid.screenOf` points in top, front and right views, in both projections; then the room's stored `x`, `y`, `base` are read from `__solid.state()` and checked against grid lines, `__solid.probe('roomDrag')` shows the preview during the drag, and one `Ctrl+Z` restores the room. In an oblique view the room must not move and the status bar must show the message once.
- **Mutation checks**, as in Phase 1: for each task the tester breaks one rule (for example, D56's "strictly beyond" or D59's tolerance) in a scratch change and shows a test fails.
- If the sandbox kills a Firefox run (as happened to `clipboard.spec.ts:125` in Phase 1), the tester closes that case through the exact-head CI run and says so.

**The random edit, undo and redo test (P2-8, R5.8).** T32 creates `src/model/p2.random.test.ts` on the pattern of T11's random sequences (`src/model/ops.surfaces.test.ts`, seeded mulberry32, the failing seed and steps printed). Its operations are Phase 1's (draw, push, move, delete, retype) plus D56 nudges to grid lines, D57 group moves, and D58 Snap selection to grid on rooms and on surfaces, with snapping on and off and IP and SI grids. After every step it runs the §3.13 invariant checker `checkSurfaceInvariants` (`src/model/invariants.ts`) on the derived set, and checks that every pair of faces that shared a plane and overlapped before a Snap-to-grid step still does after it. Undo and redo of every step must give back the recorded derived sets exactly. T34 adds the `room.move` command path (through the registry and the store) to the same file.

**Every task's PR** keeps all Phase 1 unit and e2e tests green in both browsers, except those D68.2 allows to change.

## P2-§6 Tasks

### T29 — Shared e2e helpers and test probes

**Goal:** groundwork so the Phase 2 tasks can run in pairs without sharing the hook or helper files (D66).

**Build:**
1. `src/testing/probes.ts`: `registerProbe(name, fn)` and the hook method `__solid.probe(name, ...args)`. An unknown name throws a clear error. Same gating as the hook.
2. `src/testing/hook.ts`: add `screenOf(point: Vec3): ScreenPoint | null`, built on the camera the renderer draws with. Make `screenPoint(roomId, face)` use the same code path.
3. `e2e/helpers/canvas.ts`: `screenOf`, `clickAt`, `pickRoom(page, roomId)`, `pickSurface(page, roomId, face)`, `clickEmpty`, `dragOnCanvas(page, from, to, steps)`, `runCommand(page, id, args)`, `setView(page, name)`. `pickSurface` clicks the surface and, if the selection is not then exactly that surface, clicks it once more, so it works under both the Phase 1 and the Phase 2 click rules.
4. `e2e/helpers/names.ts`: `surfaceLabel(face)` returns the accepted label(s) for a face; for now both the compass label and the D55 name are accepted.
5. Move every Phase 1 spec that clicks to select a surface onto `pickSurface`, and every hard-coded surface-name assertion onto `surfaceLabel`. Today these are: `clipboard`, `clipboard.tester`, `draw-ground`, `draw`, `edit-surface`, `edit-surface.tester`, `file`, `focus`, `inspector`, `inspector.tester`, `keyboard`, `keyboard.tester`, `owner-guide-s16.tester`, `paste-preview`, `perf`, `preferences`, `project-settings`, `project-settings.tester`, `selection`, `selection.tester`, `shared-shortcuts`, `shortcut-manager`, `shortcut-manager.round1.tester`, `shortcut-manager.tester`, `view`. The developer greps again and lists the final set in the PR. Test behaviour does not change.

**Acceptance criteria:**
1. Unit: `probe` returns a registered probe's value and throws on an unknown name; `screenOf` of a room corner matches three.js `Vector3.project` on the renderer's camera within 0.5 px.
2. e2e (both browsers): a small `e2e/helpers.spec.ts` uses each helper once, including `pickSurface` on a surface.
3. The whole Phase 1 e2e suite is green in both browsers on the PR, with the same number of tests as on `main` (the PR states both numbers).
4. No product behaviour changes: `git diff --stat main -- src` shows only `src/testing/**`.

**Files:** `src/testing/probes.ts` (new), `src/testing/hook.ts`, `src/testing/*.test.ts`, `e2e/helpers/canvas.ts` (new), `e2e/helpers/names.ts` (new), `e2e/helpers.spec.ts` (new), the Phase 1 specs in build step 5. **Depends on:** Phase 1 (merged). **Parallel with:** none. **Owner approval before merge:** no.

### T30 — Room-first selection, Esc steps up, commit before click

**Goal:** P2-R1 (supersedes the click part of R5.5): P2-1 and P2-2.

**Build:**
1. `src/features/selection/clickRule.ts`: `clickResult(selection, hit, shift)` implementing the D52 table. `hit` is `{ roomId, face } | null`.
2. `src/features/selection/commands.ts`: `selection.pick { roomId, face, shift }` (runs `clickResult`) and `selection.stepUp` (D53). Move `Escape` from `selection.clear` to `selection.stepUp`; `selection.clear` keeps its id and has no default key.
3. `src/canvas/tools/select.ts`: a click (press and release within the threshold) runs `selection.pick`, not `selection.selectSurface`. A press on empty space still clears. The surface drag still starts only on a selected surface (D38), and is unchanged in every view.
4. P2-2: tests for the D54 order. Change `src/canvas/Viewport.tsx` or `src/ui/inspector/Field.tsx` only if a test fails.
5. Update `e2e/selection*.spec.ts` and `e2e/keyboard*.spec.ts` where Phase 1 expected a click to pick a surface or Esc to clear surfaces (D68.2).
6. `docs/tasks/<card-id>/GUIDE_NOTES.md` (D68.3).

**Acceptance criteria:**
1. Unit, `clickRule.test.ts`: every row of the D52 table, both with and without Shift, including the last surface of a room toggled off, a click on another room, and a mixed selection of rooms and surfaces.
2. Unit, `selection.stepUp`: surfaces of two rooms → those two rooms; rooms and surfaces → the rooms; rooms only → empty; empty → empty. It adds no undo step.
3. Unit: the default table maps `Escape` to `selection.stepUp` in the global context, `selection.clear` has no default and is still in the manager, and the A9 check reports no conflict.
4. e2e (P2-1, both browsers, new `e2e/room-first.spec.ts`): click an unselected room → that room is selected; click one of its surfaces → that surface; click another of its surfaces → that one; click another room → that room; Shift-click a third room → added; Shift-click it again → removed; select a surface, Shift-click another surface of the same room → both; an Inspector surface row still selects that surface; `s r` and `Ctrl+A` still work; Esc steps up from surfaces to their room and then clears.
5. e2e (P2-2, both browsers): select a room, type a new width in the Inspector, click one of the room's surfaces on the canvas. The width is applied; the selection is that surface (D52); `__solid.log()` shows the width commit before `selection.pick`; one `Ctrl+Z` restores the old width only, and a second `Ctrl+Z` undoes nothing more than the step before it.
6. e2e: during a surface drag and during a paste preview, Esc still cancels them and does not change the selection level (contexts unchanged).
7. The select tool's pick still takes under 2 ms per raycast on the 50-room fixture (T12 AC5).

**Files:** `src/features/selection/clickRule.ts` (new), `src/features/selection/clickRule.test.ts` (new), `src/features/selection/commands.ts`, `src/features/selection/*.test.ts`, `src/canvas/tools/select.ts`, `src/canvas/tools/select.test.ts`, `src/canvas/Viewport.tsx` and `src/ui/inspector/Field.tsx` (only if build step 4 needs a fix), `e2e/room-first.spec.ts` (new), `e2e/selection*.spec.ts`, `e2e/keyboard*.spec.ts`, `e2e/focus.spec.ts` (only if P2-2 needs it). **Depends on:** T29. **Parallel with:** T31. **Owner approval before merge:** no.

### T31 — Generic surface names

**Goal:** P2-R5: P2-6.

**Build:**
1. `src/model/names.ts`: `surfaceOrdinal(room, face)` and `surfaceName(room, face, effectiveType)` per D55.
2. Replace every UI use of a compass surface label with `surfaceName`: `src/ui/inspector/format.ts` (the face labels and the "+x, east" orientation text become "Wall 2" and "+x"), the Inspector room and surface panels and partner rows, and any status message that names a surface.
3. Paste side labels in `src/features/paste/commands.ts` drop compass words ("right (east)" → "right (+x)"), unless the owner answers Q23 otherwise.
4. Tighten `e2e/helpers/names.ts` so `surfaceLabel` accepts only the D55 name, and fix any spec still asserting a compass name outside T30's files.
5. A unit test that renders the Inspector for every face of a room and its partners and finds no `\b(north|south|east|west)\b` (any case) in the text; and a source check that no UI string literal under `src/ui/**` and `src/features/**` contains "north wall", "east wall" and so on. Internal face ids (`'north'` etc.) and API error messages that list face ids are allowed.
6. `docs/tasks/<card-id>/GUIDE_NOTES.md` (D68.3).

**Acceptance criteria:**
1. Unit, `names.test.ts`: bottom → Floor 1; top → Roof 1 when its effective type is `roof`, Ceiling 1 when `ceiling`; south, east, north, west → Wall 1, 2, 3, 4. Retyping the top changes only the word. Moving, resizing, retyping and undoing a room never changes any name (a property test over random edits). The function takes no geometry.
2. Unit: the no-compass checks in build step 5 pass, and fail if one compass label is put back (the tester shows this).
3. e2e (P2-6, both browsers, new `e2e/names.spec.ts`): the Inspector shows Floor 1, Wall 1 to Wall 4 and Roof 1 for a lone room; after a room is stacked on it, the lower room's top reads Ceiling 1 and keeps number 1; after a move, a resize, a retype and an undo, the names are the same; a partner row names the partner's wall by its generic name.
4. e2e: opening `e2e/fixtures/rooms-50.solid.json` (a Phase 1 file) and saving with no edits gives JSON equal to the fixture after the Phase 1 model round trip (names add nothing to the file); `__solid.surfaces()` ids are unchanged.
5. The full suite is green in both browsers.

**Files:** `src/model/names.ts` (new), `src/model/names.test.ts` (new), `src/ui/inspector/**` except `Field.tsx`, `src/ui/Inspector.tsx`, `src/ui/Inspector.test.tsx`, `src/features/paste/commands.ts` and its tests, `e2e/helpers/names.ts`, `e2e/names.spec.ts` (new), and Phase 1 specs with compass text outside T30's list. **Depends on:** T29. **Parallel with:** T30. **Owner approval before merge:** no.

### T32 — Grid lines: nudge, drag and Snap selection to grid

**Goal:** P2-R6 (supersedes the snapping part of R5.6 and R5.7): P2-7, plus the random test (P2-§5).

**Build:**
1. `src/model/gridSnap.ts`: `isOnGrid(v, g)` (D56 tolerance), `nextGridLine(v, g, dir, count)`, `nearestGridLine(v, g)`, and `snapGroupDelta(rooms, axis, rawDelta, g, snap)` (D57).
2. `src/features/nudge/commands.ts`: with snapping on, surface nudges and room nudges go to grid lines (D56, D57); with snapping off, Phase 1 steps. Each nudge is still one `transact`. D38 (mixed selections move rooms) is unchanged.
3. `src/features/gridSnap/commands.ts`: `selection.snapToGrid` per D58, default `Ctrl+Shift+G` (D63), with a toolbar entry in the edit group (D67 not needed: it has no state). Disabled with an empty selection.
4. `src/model/p2.random.test.ts`: the random test in P2-§5.
5. A test that the Phase 1 surface drag already ends on absolute grid lines from an off-grid start (`snapPushDistance`).
6. `docs/tasks/<card-id>/GUIDE_NOTES.md`.

**Acceptance criteria:**
1. Unit, `gridSnap.test.ts`: on-grid values (including 1e-7 m off) move a full step; an off-grid value moves to the first line beyond it in each direction; Shift (count 10) lands on the tenth line; IP grid 0.3048 m and SI grid 0.5 m both work; negative coordinates work; results are rounded to 1e-6 m.
2. Unit, nudge commands: an off-grid surface nudges onto the next line in one press; an on-grid surface moves one step; a shared wall moves in both rooms (R5.8); the R5.9 clamp still holds; with snapping off, a nudge moves exactly one or ten steps. A room nudge puts the group's lowest corner on the next line and keeps sizes.
3. Unit, `selection.snapToGrid`: every face of each selected room ends on a grid line in one undo step; a room thinner than half a step ends exactly one step thick; a wall shared with an unselected room moves in both rooms and stays shared; a selected surface goes to its nearest line; nothing to do → no undo step; the clamp case leaves the face clamped and puts the blocking room's name in the status message.
4. Unit: the default table maps `Ctrl+Shift+G` to `selection.snapToGrid`, with no conflict and no reserved chord.
5. The random test passes for at least 50 seeds × 40 steps from each T11 start model, with `checkSurfaceInvariants` empty after every step, shared planes kept by Snap to grid, and exact undo and redo.
6. e2e (P2-7, both browsers, new `e2e/grid-snap.spec.ts`): an off-grid room (set through `room.setSize` and a nudge with snapping off) comes back onto the grid with one arrow press with snapping on; a surface drag ends on a grid line; `Ctrl+Shift+G` on two rooms sharing a wall puts every face on grid lines, keeps the wall shared (the Inspector shows the partner), and one `Ctrl+Z` restores both rooms; with snapping off (`g s`), a nudge moves one step.

**Files:** `src/model/gridSnap.ts` (new) and test, `src/features/nudge/commands.ts` and its tests (including the Phase 1 `t13*.tester.test.ts` where D68.2 applies), `src/features/gridSnap/commands.ts` (new) and test, `src/model/p2.random.test.ts` (new), `src/model/ops.ts` (only if a helper must move), `e2e/grid-snap.spec.ts` (new). **Depends on:** T30, T31 (step order; T32 itself needs only T29). **Parallel with:** T33. **Owner approval before merge:** no.

### T33 — Orthographic projection and its preference

**Goal:** P2-R3: P2-4 (D61, D62, D63, D67).

**Build:**
1. `src/canvas/renderer.ts`: both cameras and `activeCamera`; `src/canvas/camera.ts`: the projection in `apply` (D61), `CameraInfo.projection`, ortho framing in `frameBounds`, and `zoomAt` checked in ortho.
2. Camera types widened to three.js `Camera` in `src/canvas/picking.ts`, `src/canvas/pointer.ts`, `src/canvas/sceneSync.ts`, `src/canvas/Viewport.tsx`; `rayAt` uses `setFromCamera` on `activeCamera` (today it starts every ray at the camera position, which is wrong in ortho, where rays start on the near plane and are parallel); `groundPointAt` uses `rayAt`. Any screen-size scale in `sceneSync.ts` uses the ortho world-per-pixel in ortho. `src/canvas/grid.ts` fades by controller distance.
3. `src/core/state.ts` (`UserPrefs.projection`, default `perspective`), `src/prefs/schema.ts` (`migratePrefs` and the field check, D62), `src/features/prefs/commands.ts` (`prefs.apply` accepts `projection`).
4. `src/features/view/commands.ts`: `view.toggleProjection`, default `Ctrl+Shift+O`, with a toolbar entry whose label shows the current projection; `src/core/command.ts` and `src/ui/Toolbar.tsx`: `toolbar.label` and `toolbar.pressed` (D67).
5. `src/prefs/fixtures/phase1-prefs.json`: a record written by `release/v1`'s `serializePrefs` (SI, 0.5 m grid, snap off, one gesture override); the developer states how it was produced.
6. `docs/tasks/<card-id>/GUIDE_NOTES.md`.

**Acceptance criteria:**
1. Unit, prefs: the Phase 1 fixture parses to the same prefs as on `release/v1` plus `projection: "perspective"`, with no problem message; serializing writes `projection`; parse(serialize(p)) round-trips for both values; an invalid value gives `perspective` and one problem; loading writes nothing (T27 rule).
2. Unit, camera: switching projection keeps target, direction and distance; the ortho half-height equals `distance × tan(FOV/2)`; in both projections, `zoomAt` keeps the anchor's screen point within 0.5 px; `frameBounds` puts all 8 corners of a box inside the view with at least one near the edge (NDC 0.8 to 1); pan moves the target by the same world amount in both.
3. Unit, picking: `rayAt` in ortho gives parallel rays in the view direction; the nearest-hit rule picks the front room of two in a line; `groundPointAt` works in an ortho top view and returns no hit for an edge-on ortho front view, like perspective.
4. Unit: the default table maps `Ctrl+Shift+O` to `view.toggleProjection`, with no conflict and no reserved chord; the toolbar entry's label and `aria-pressed` follow the preference.
5. e2e (P2-4, both browsers, new `e2e/ortho.spec.ts`): the toolbar button and `Ctrl+Shift+O` toggle the projection (`__solid.camera().projection`); in ortho, pan, orbit, wheel zoom (with and without Ctrl), Ctrl+middle zoom, the orbit cube, `view.orbitToSelection` and `view.zoomExtents` work; picking selects the right surface in the six named views and one oblique view; a box draws in the ortho top view; a surface drags; a paste ghost follows the cursor; the choice survives a reload; the projection is not in a saved project file.
6. The 50-room perf checks (T18) still pass in both projections.

**Files:** `src/canvas/renderer.ts`, `src/canvas/camera.ts`, `src/canvas/picking.ts`, `src/canvas/pointer.ts`, `src/canvas/sceneSync.ts`, `src/canvas/grid.ts`, `src/canvas/Viewport.tsx`, their tests, `src/core/state.ts`, `src/core/command.ts`, `src/ui/Toolbar.tsx`, `src/prefs/schema.ts` and tests, `src/prefs/fixtures/phase1-prefs.json` (new), `src/features/prefs/commands.ts`, `src/features/view/commands.ts` and tests, `e2e/ortho.spec.ts` (new). **Depends on:** T30, T31 (step order; T33 itself needs only T29). **Parallel with:** T32. **Owner approval before merge:** no.

### T34 — Room drag in straight-on views

**Goal:** P2-R2: P2-3 (D57, D59, D60), in both projections.

**Build:**
1. `src/canvas/straightOn.ts`: `straightOnAxis(direction)` → `'x' | 'y' | 'z' | null` with the 1° tolerance (D59), and a `straightOn` probe.
2. `src/canvas/tools/roomDrag.ts`: the D60 drag (plane, raw delta, `snapGroupDelta`, preview, commit, Esc), with a `roomDrag` probe; `src/canvas/tools/select.ts`: a press on a room-level room hands over to it. `src/canvas/pointer.ts` only if the press ownership needs it.
3. `src/features/room/commands.ts`: `room.move { roomIds, dx, dy, dz }`, one `transact`, using `moveRooms`; it rejects unknown ids and non-finite numbers and applies the base-elevation rules.
4. The non-straight-on status message, once per drag.
5. `src/model/p2.random.test.ts`: add the `room.move` command path with undo and redo through the store.
6. `docs/tasks/<card-id>/GUIDE_NOTES.md`.

**Acceptance criteria:**
1. Unit, `straightOn.test.ts`: the six named view directions give their axis; 0.9° off gives the axis; 1.1° off gives null; roll does not matter.
2. Unit, `roomDrag.test.ts`: in top, front and right views, the delta has no component along the view axis; with snapping on, the group's lowest corner ends on grid lines; two selected rooms move by the same delta and keep their shared wall; below the threshold it is a click; Esc restores and adds no undo step; a press on a surface-level room starts a surface drag, not a room drag.
3. Unit, `room.move`: one undo step; sizes unchanged; adjacency appears and ends with contact (P2-R2.6); invalid args throw without changing the model.
4. The random test with `room.move` passes with `checkSurfaceInvariants` empty after every step.
5. e2e (P2-3, both browsers, both projections, new `e2e/room-drag.spec.ts`): in plan view a selected room drags in x/y, in front view in x/z, in right view in y/z, each ending with its lowest corner on grid lines and its size unchanged; one `Ctrl+Z` restores it; Esc during the drag restores it with no undo step; dragging two selected rooms moves both; in an oblique view the room does not move and the status bar shows the message once; a surface drag still works in an oblique view.
6. The select tool's click and surface-drag tests from T30 and Phase 1 stay green.

**Files:** `src/canvas/straightOn.ts` (new) and test, `src/canvas/tools/roomDrag.ts` (new) and test, `src/canvas/tools/select.ts` and test, `src/canvas/pointer.ts` (only if needed), `src/features/room/commands.ts` and tests, `src/model/p2.random.test.ts`, `e2e/room-drag.spec.ts` (new). **Depends on:** T32, T33. **Parallel with:** T35. **Owner approval before merge:** no.

### T35 — Parts of a partly shared surface

**Goal:** P2-R4.1, .2 and .4: P2-5 (D64).

**Build:**
1. `src/model/surfaces.ts`: export `exposedBoundary(room, face)`, moved out of `deriveSurfaces` with no change in behaviour.
2. `src/model/parts.ts`: `surfaceParts(surface, set)` per D64, returning for each part its boundary, partner (room id, room name, face), area and its rectangles in world coordinates (for T36).
3. `src/ui/inspector/PartsList.tsx` in the surface panel (`src/ui/inspector/SurfacePanel.tsx`): one row per part, with the boundary, the partner room and generic surface name, and the area in the current units; a total line that equals the surface area; the overlap note when D64 says so. Row elements carry `data-part-index` for T36.
4. `docs/tasks/<card-id>/GUIDE_NOTES.md`.

**Acceptance criteria:**
1. Unit, `parts.test.ts`: a lone wall → one *Outdoors* part with the whole area; a fully shared wall → one *Surface* part; room B against part of A's wall → a *Surface* part with B's area and an *Outdoors* part with the rest, summing to the wall's area within 1e-9 m²; two partners on one wall → two *Surface* parts and the exposed rest; a floor at base 0 partly above a below-grade room → a *Surface* part and a *Ground* part; overlapping partners → the union is used and the overlap flag is set.
2. Unit: `deriveSurfaces` output is unchanged by the `exposedBoundary` move (the Phase 1 surface tests pass unchanged).
3. Unit, `PartsList`: the displayed areas, at the display precision, sum to the displayed surface area within one unit of the last digit, in IP and SI.
4. e2e (P2-5, both browsers, new `e2e/parts.spec.ts`): the owner's O6 case: A, B against part of A's east wall, C on A. A's wall (by its generic name) lists a *Surface* part naming B's wall with its area and an *Outdoors* part with its area; the total is A's wall area; after moving B by a nudge and after undo, the parts are correct again; A's floor shows one *Ground* part and C's floor one *Surface* part.

**Files:** `src/model/surfaces.ts`, `src/model/parts.ts` (new) and test, `src/ui/inspector/PartsList.tsx` (new) and test, `src/ui/inspector/SurfacePanel.tsx`, `e2e/parts.spec.ts` (new). **Depends on:** T31 (names), T32 and T33 (step order). **Parallel with:** T34. **Owner approval before merge:** no.

### T36 — Part hover highlight

**Goal:** P2-R4.3 (D65). If the owner strikes P2-R4.3, this task is dropped and nothing else changes.

**Build:**
1. `src/canvas/partHighlight.ts`: `setPartHighlight(rects | null)`, `onChange`, and a `partHighlight` probe.
2. The overlay in `src/canvas/sceneSync.ts` (or `src/canvas/renderer.ts`): semi-transparent quads a few millimetres in front of the surface, drawn on top of the selection highlight, in both projections.
3. `src/ui/inspector/PartsList.tsx`: `pointerenter` and `pointerleave` on part rows set and clear the highlight; the highlight clears when the selection changes or the model changes.

**Acceptance criteria:**
1. Unit: entering a row sets that part's rectangles; leaving clears them; a selection change or an undo clears them; nothing is added to the store or the history.
2. e2e (both browsers, new `e2e/parts-hover.spec.ts`): hovering the *Surface* part row of the O6 case makes `__solid.probe('partHighlight')` return B's overlap rectangle; hovering the *Outdoors* row returns the rest; moving off clears it; the same in ortho.
3. The 50-room perf checks still pass.

**Files:** `src/canvas/partHighlight.ts` (new) and test, `src/canvas/sceneSync.ts` or `src/canvas/renderer.ts`, `src/ui/inspector/PartsList.tsx` and test, `e2e/parts-hover.spec.ts` (new). **Depends on:** T33, T35. **Parallel with:** none. **Owner approval before merge:** no.

### T37 — Owner guide and Phase 2 acceptance

**Goal:** P2-R7 and the end of P2-8.

**Build:**
1. `docs/OWNER_GUIDE.md`: room-first selection, including the mouse way to select a room (F2: "click a room once to select it; click again on one of its surfaces to select that surface; Esc steps back up"); room drag in straight-on views; the projection toggle and its toolbar button; the parts list (and the hover highlight if T36 merged); the generic names; nudges to grid lines and Snap selection to grid. Built from the tasks' `GUIDE_NOTES.md`.
2. F1: one clear note near the top: "On a Mac, `Ctrl` in this guide means the **Control** key, not Cmd. Cmd shortcuts work only if you bind them in the shortcut manager." Mac wording at each `Ctrl` shortcut where it matters (for example "Control+Shift+O").
3. Zoom (P2-R7.4): "The mouse wheel zooms, with or without Ctrl. Ctrl+middle drag also zooms."
4. No compass surface names left in `docs/OWNER_GUIDE.md` or `README.md` (compass words are allowed only for the site's north angle and longitude).
5. `README.md`: a short Phase 2 feature line.
6. `docs/ACCEPTANCE.md`: a new "Phase 2" section with a table of P2-1 to P2-8 and their evidence (unit test files, e2e specs, the sandbox results in both browsers and the exact-head CI run), and the owner's Mac checklist O-P2-1 to O-P2-8 (P2-§8). The Phase 1 sections are not changed.
7. A tester e2e may follow the guide's new sections as written (like `owner-guide-s16.tester.spec.ts`).

**Acceptance criteria:**
1. `grep -niE '\b(north|south|east|west)\b' docs/OWNER_GUIDE.md README.md` finds only site or north-angle lines (the PR lists them).
2. Every new command (`selection.pick` is internal to the click and is not described as a shortcut) appears in the guide with its default keys: `selection.stepUp` (Esc), `selection.snapToGrid` (Ctrl+Shift+G), `view.toggleProjection` (Ctrl+Shift+O).
3. F1, F2 and the zoom sentence are present as written above.
4. `docs/ACCEPTANCE.md` Phase 2 table lists evidence for each of P2-1 to P2-8, tested at one `main` commit in both browsers in the sandbox and in CI, with the test counts.
5. The owner has walked the Mac checklist and written what he saw (P2-8).

**Files:** `docs/OWNER_GUIDE.md`, `docs/ACCEPTANCE.md`, `README.md`, optionally `e2e/owner-guide-p2.tester.spec.ts` (new). **Depends on:** T29 to T36. **Parallel with:** none. **Owner approval before merge:** **yes.** The owner walks the Mac checklist (P2-§8) in Firefox and Chrome and confirms the guide reads right for a Mac user. If the PR has only docs, CI skips it and it merges on review and the owner's approval (§4 rule F); if a tester spec is added, it needs a green `ci` run as well.

## P2-§7 Traceability

| SPEC id | Tasks | Tests |
| --- | --- | --- |
| P2-R1.1 to .6, P2-1 | T30 (T29 helpers) | `clickRule.test.ts`, `e2e/room-first.spec.ts` |
| P2-R1.7, P2-2 | T30 | `e2e/room-first.spec.ts` (P2-2 case) or `e2e/focus.spec.ts` |
| P2-R1.8 (Esc) | T30 | `selection` command tests, `e2e/room-first.spec.ts` |
| P2-R2, P2-3 | T34 | `straightOn.test.ts`, `roomDrag.test.ts`, `e2e/room-drag.spec.ts` |
| P2-R3, P2-4 | T33 (T34 for the drag in ortho, T36 for the highlight in ortho) | camera, picking and prefs tests, `e2e/ortho.spec.ts` |
| P2-R4.1, .2, .4, P2-5 | T35 | `parts.test.ts`, `PartsList` test, `e2e/parts.spec.ts` |
| P2-R4.3 | T36 | `partHighlight` test, `e2e/parts-hover.spec.ts` |
| P2-R5, P2-6 | T31, T37 (docs) | `names.test.ts`, the no-compass checks, `e2e/names.spec.ts` |
| P2-R6, P2-7 | T32 (T34 for room drag snapping) | `gridSnap.test.ts`, nudge and snap tests, `p2.random.test.ts`, `e2e/grid-snap.spec.ts` |
| P2-R7 | T37 | the checks in T37 |
| P2-8 | all; closed by T37 | every new action is a registry command (D52 to D63), the A9 conflict checks, both browsers, CI, guide, owner checklist |
| P2.5 prefs | T33 | Phase 1 prefs fixture test |
| P2.5 Phase 1 files | T31 | the rooms-50 save round trip |
| P2.6 out of scope | none | object snap, align commands, surface splitting, booleans, the overlap error, windows, doors, non-rectangular rooms, EnergyPlus and fluid work are not built |
| P2.8 kept open | D55, D64, D58 | names extend to n surfaces from stored order; parts and union code work per surface and can feed the overlap error and the 0.5 mm tolerance later; no change to the project file |

Fluid question 10 (schema ownership) is not answered here. It belongs to the loads-phase plan (P2.8 item 10).

## P2-§8 Owner checks on the Mac (for T37)

T37 copies this list into `docs/ACCEPTANCE.md` as the Phase 2 owner checklist. CI and the sandbox check every behaviour; these items are for what only the owner can judge on his Mac, in current Firefox and Chrome.

1. **O-P2-1 Room-first clicks (P2-1).** With your mouse and trackpad: does one click select a room, a second click a surface, and Esc step back up? Does Shift-click on a selected room remove it as you expect (Q20)?
2. **O-P2-2 The O11 case (P2-2).** Type a width, click the room: is the width applied and is the result what you expect?
3. **O-P2-3 Room drag (P2-3).** In plan, front and a side view, in both projections: does the drag feel direct and land on the grid? In an oblique view, is the status message clear?
4. **O-P2-4 Orthographic view (P2-4).** Does `Control+Shift+O` and the toolbar button switch cleanly? Does zoom to cursor feel right in ortho? Does the grid look right?
5. **O-P2-5 Parts (P2-5).** Your O6 case: do A's wall parts show the adjacency the way you wanted? Does hovering a row highlight the right region?
6. **O-P2-6 Names (P2-6).** Floor 1, Wall 1 to 4, Roof 1 or Ceiling 1: is Wall 1 where you would look for it (D55)?
7. **O-P2-7 Grid (P2-7).** Does one arrow press bring an off-grid room back? Does `Control+Shift+G` do what you expect on rooms that share a wall?
8. **O-P2-8 Mac keys and the guide (P2-R7).** Do `Control+Shift+O` and `Control+Shift+G` work, and do the Cmd versions do nothing (unless you bind them)? Does the guide's F1 note make Control vs Cmd clear?

## P2-§9 Risks

| Id | Risk | Mitigation |
| --- | --- | --- |
| R-P2-1 | CI passes the 15-minute timeout (raised from 10 on 2026-12-15) as e2e grows; flag at 13 minutes | P2-§5 budget rule; Q26 |
| R-P2-2 | Moving the click rule breaks many Phase 1 e2e specs at once | T29 moves them onto `pickSurface` first, which works under both rules |
| R-P2-3 | Ortho clipping or depth artefacts with the 2000 m standoff | near 1 m, far 4000 m; T33 checks the 50-room fixture and a 0.3 m room in ortho; the owner looks in O-P2-4 |
| R-P2-4 | The ortho toggle misses a Phase 1 path that assumed perspective | every camera user takes the `Camera` type, so typecheck lists them; the ortho e2e covers every navigation and edit path |
| R-P2-5 | Snap to grid is stopped by an unselected neighbour's minimum size | D58 clamp and status message; Q25 |
| R-P2-6 | Overlapping rooms make the parts list sum exceed the area | D64 note; Q24; the overlap error comes later (P2.8) |
| R-P2-7 | The sandbox SIGKILLs a Firefox run | close that case through the exact-head CI run (P2-§5) |

## P2-§10 Known limits added by Phase 2

- K20. Rooms move only in straight-on views (P2-R2.3).
- K21. Parts are display only; the export phase splits surfaces (P2-R4.4).
- K22. Overlapping rooms are allowed and only noted in the parts list until the overlap error (P2.8).
- K23. The projection is per user, not per project (P2-R3.3).

## P2-§11 Open questions

Every question has a proposed default. The plan follows the default unless the owner answers otherwise in review. **(owner)** marks behaviour the owner sees.

| Q | Question | Proposed default | Where |
| --- | --- | --- | --- |
| Q20 | **(owner)** Shift-click on a surface of a room that is selected as a whole: remove the room, or add that surface? | **Remove the room** (P2-R1.4's "removes it if it is"). To add surfaces, click one surface first, then Shift-click more | D52, T30 |
| Q21 | **(owner)** When several rooms are dragged or nudged, which corner snaps? | **The group's lowest corner**; all rooms move by one delta, so their layout and shared walls stay. Snap selection to grid then puts each room on the grid | D57, T32, T34 |
| Q22 | **(owner)** Should a press-and-drag on an *unselected* room in a straight-on view select and move it in one gesture? | **No.** SPEC says "a selected room", and Phase 1 drags only what is selected (D38). Click first, then drag | D60, T34 |
| Q23 | **(owner)** Paste side labels say "left (west)". Drop the compass word? | **Yes:** "left (−x)", "right (+x)", "back (+y)", "front (−y)", so no compass words remain in the UI except site settings | D55, T31 |
| Q24 | **(owner)** If rooms overlap, partner parts on one wall can overlap and their sum can exceed the wall area. What should the list show? | **Each partner part with its own area, the exposed part from the union, and the note "Parts overlap because rooms overlap"** instead of the sum line | D64, T35 |
| Q25 | Snap selection to grid would shrink an unselected neighbour below one grid step. What then? | **Clamp as `pushFace` does (R5.9), keep the rest of the snap as one undo step, and name the blocking room in the status bar** | D58, T32 |
| Q26 | CI is near its 10-minute timeout. Raise it if Phase 2 e2e pushes it over? | **Keep 10 minutes and the budget rule in P2-§5.** If a run passes 8.5 minutes, the PM brings the owner the choice: raise the timeout (more Actions minutes per run) or move e2e checks to unit tests. Owner decision 2026-12-15: raised to 15 minutes; flag at 13. | P2-§5 |
| Q27 | **(owner)** Should the projection toggle animate? | **No, it switches at once.** The visible scale at the target stays the same, so there is no jump | D61, T33 |
| Q28 | **(owner)** Esc moves to the new `selection.stepUp`. `selection.clear` keeps no default key. Fine? | **Yes.** Saved overrides keep working because ids do not change | D53, T30 |
| Q29 | **(owner)** Wall 1 is the wall the Front view looks at (the −y wall), then counter-clockwise from above. Fine? | **Yes** (D55's reason: EnergyPlus order and later polygon rooms) | D55, T31 |
| Q30 | Snap selection to grid when snapping is off: run or refuse? | **Run.** It is an explicit command | D58, T32 |
| Q31 | **(owner)** Default keys `Ctrl+Shift+O` (projection) and `Ctrl+Shift+G` (Snap selection to grid). On a Mac these are Control+Shift+O and Control+Shift+G. Fine? | **Yes**, per the checks in D63. Both can be rebound in the manager | D63, T32, T33 |

**Remaining open questions (Phase 2 revision 1):** Q20 to Q31, each with the default above. None blocks T29, T30 or T31 from starting: the defaults are cheap to change inside the task that owns them.
