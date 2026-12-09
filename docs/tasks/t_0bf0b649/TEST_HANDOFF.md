# T10 test handoff: orbit cube, view commands, Preferences dialog

Use the branch on the card, `wt/t_0bf0b649`. Run everything from the repo root.

## Setup
```
npm ci
export TMPDIR=$HOME/scratch/t10   # the sandbox /tmp is noexec
mkdir -p $TMPDIR
```
Port 4173 can already be taken by another card's server. If `npx playwright test` fails with "Port 4173 is already in use", copy the config (`sed 's/4173/4391/g' playwright.config.ts > pw.local.config.ts`), pass `-c pw.local.config.ts`, and delete the copy afterwards.

## Full suite and expected counts
| Command | Expected |
|---|---|
| `npm run lint` | clean |
| `npx tsc -b` | clean |
| `npx vitest run` | 74 files, 1343 tests pass |
| `npx playwright test --project=chromium` | 55 pass |
| `xvfb-run -a npx playwright test --project=firefox` (or `npm run e2e:firefox`) | 55 pass |

New files: unit `src/canvas/orbitCube.test.ts`, `src/canvas/cameraView.test.ts`, `src/features/view/orientation.test.ts`, `src/ui/prefs/draft.test.ts`, `src/ui/PreferencesDialog.test.tsx` (and additions to `src/canvas/Viewport.test.tsx`); e2e `e2e/view.spec.ts` (9 tests), `e2e/preferences.spec.ts` (9 tests).

## Acceptance criteria and where they are covered
| # | Criterion | Test |
|---|---|---|
| 1 | Top face: straight down, north up. Corner: isometric. Edge: 45 degrees. Each runs `view.setOrientation` | `e2e/view.spec.ts` "the Top face…", "a corner gives…", "every click on the cube…"; unit `orbitCube.test.ts` |
| 2 | Cube turns with the camera within 1 degree | `e2e/view.spec.ts` "the cube turns with the main camera…" and "…after the Top view and a yaw" |
| 3 | Grid size changes spacing and snap step; snap off allows off-grid values; reload keeps it for a new project | `e2e/preferences.spec.ts` "a new grid size changes…" |
| 4 | Rebind Orbit to Alt+right, Save, reload; Alt+right-drag orbits, Shift+middle does not (real mouse, both browsers) | `e2e/preferences.spec.ts` "rebind Orbit to Alt+right…" |
| 5 | Plain left/right refused with no chip; Shift+middle for Pan conflicts on both rows, Save disabled; removing a chip enables Save | `e2e/preferences.spec.ts` "a plain left or plain right click…", "Shift+middle for Pan conflicts…" |
| 6 | Cancel leaves `state.prefs` and `project.settings` unchanged | `e2e/preferences.spec.ts` "Cancel after edits…"; unit `PreferencesDialog.test.tsx` |
| 7 | `v t`, `v h`, `f` (and `o p`) work from the keyboard | `e2e/view.spec.ts` "view keys"; `e2e/preferences.spec.ts` "o p opens…" |

## Manual cases (in a browser, `npm run build && npx vite preview`)
1. Open the app. The cube sits in the top-right corner with Top, Front, Right and the other labels. Expected: it shows the same orientation as the scene.
2. Click the cube's Top face. Expected: after about 0.2 s the view looks straight down, the +y axis points up the screen.
3. Click a cube corner. Expected: an isometric view. Click an edge. Expected: a view tilted 45 degrees.
4. Shift+middle-drag in the scene. Expected: the cube turns with it.
5. `o p`: the dialog opens. Type `0.5` with units SI, untick snap, Save. Expected: the grid is drawn at 0.5 m, and the cursor no longer snaps.
6. In the dialog, click the Pan capture area with Shift+middle. Expected: both Pan and Orbit rows show a conflict and Save is disabled. Remove the chip on Orbit. Expected: Save is enabled.

## Edge cases and failure paths
- `registry.run('view.setOrientation', { direction: { x: 0, y: 0, z: 0 } })` (also NaN, strings, arrays, no `direction`): `ran: false`, `reason: 'bad-args'`.
- `view.setOrientation` with no args changes nothing.
- A drag or wheel during a 200 ms view change stops it; the camera stays where the gesture put it.
- With `prefers-reduced-motion: reduce` (e2e uses `page.emulateMedia`) `animating` is false right after the command.
- A Shift+middle press and an Alt+right press in a capture area must not scroll the dialog or open a context menu (e2e, with a window capture listener checking `defaultPrevented`).
- Dragging orbit past the straight-down limit leaves the camera as it is; dragging back leaves the plan view.

## Fix round 1: added cases
Run `npx vitest run src/ui src/canvas` for the unit cases; the e2e cases are in the playwright commands above.
| What | Input | Expected | Where |
|---|---|---|---|
| Settings note | open the dialog | text "These apply to this project and are remembered for new projects" | `PreferencesDialog.test.tsx` "plan texts" |
| Wheel note | open the dialog | "The mouse wheel always zooms" inside the "Mouse gestures" fieldset | same |
| No-chord note | remove `Shift+Middle` from Orbit | "Orbit has no mouse binding; use the orbit cube or the view shortcuts" in the Orbit row only; no "Unbound" | same |
| Cube labels | `createCubeGeometry()` | per face, texture +v = up (sides +z, Top +y, Bottom +y) and +u = (-normal) x up | `orbitCube.test.ts` "face labels" (6 cases) |
| Refusal wording | plain left or right press in a capture area | text starts "Plain left and right clicks are reserved for selecting"; button 3 gives "cannot be used" | `draft.test.ts`, `PreferencesDialog.test.tsx`, e2e AC5 |
| Save once | edit units, grid, snap and gestures, Save | exactly one `prefs.apply`, with units, gridSize, snap and all three gestures | `PreferencesDialog.test.tsx` "Save and Esc" |
| Esc | edit, then fire `cancel` on the dialog | dialog closes; `prefs` and `project.settings` unchanged | same |
| Real presses | Shift+middle and Alt+right in the Zoom capture area | chip added; `window.scrollY` unchanged; every recorded `contextmenu`/`auxclick` has `defaultPrevented` | `e2e/preferences.spec.ts`, last two tests |
| Cube hit | left press on the Top region | one `view.setOrientation`, no tool down | `Viewport.test.tsx` |
| Cube miss | left press at the empty corner of the box; Shift+middle press and drag there | tool gets the left press, no `view.setOrientation`; Shift+middle orbits the camera | `Viewport.test.tsx` "the orbit cube box" |
| Other buttons on a region | right and middle press on Top | prevented, no `view.setOrientation` | same |
| Release elsewhere | press at (100,400), release at (300,500), no move | tracker equals the release ground. Fails if `track()` is removed from `onUp` | `Viewport.test.tsx` "(T9)" |
