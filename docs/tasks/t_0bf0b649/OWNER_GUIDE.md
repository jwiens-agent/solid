# T10: Orbit cube, view commands, Preferences dialog

Kanban card: t_0bf0b649

## What changed and why
The viewport now has a labelled orbit cube in its top-right corner. It turns with the camera, and a click on one of its 26 regions (6 faces, 12 edges, 8 corners) moves the view there. Eight view commands were added (`view.setOrientation`, the six named views, `view.orbitToSelection`), with the keys from the plan (`v t`, `v u`, `v f`, `v k`, `v l`, `v r`, `v h`, `f`). The stub Preferences dialog is now real: units, grid size, snap, and mouse-gesture rebinding with Save and Cancel (R4.2, R4.4, R6.3).

View changes animate for 200 ms, and happen at once when the system asks for reduced motion. A straight-down or straight-up view has +y (north) up on the screen, so the plan view reads like a map.

## How to run
```
npm ci
npm run build && npx vite preview
```
Open the printed address (or `npm run dev` for a quick look; tests use the build).

## Manual checks
1. Look at the top-right corner. Expected: a cube with face labels, showing the same orientation as the scene.
2. Click the Top face. Expected: the view eases (about 0.2 s) to straight down, north up.
3. Click a corner, then an edge. Expected: an isometric view, then a 45-degree view.
4. Shift+middle-drag in the scene. Expected: the cube turns with the scene. Shift+middle-drag starting in an empty corner of the cube box also orbits.
5. Press `v` then `h`. Expected: home view. `v` then `t`: top view. `f`: frames the selection (or the whole model).
6. Press `o` then `p`. Expected: the Preferences dialog. Set units to metres, grid `0.5`, untick snap, Save. Expected: the grid is drawn coarser (0.5 m is larger than 1 ft), and snapping is off. Reload the page: the same values return.
7. In the dialog, click the Orbit capture area with Alt held and the right mouse button. Expected: an `Alt+Right` chip appears. Remove `Shift+Middle` from Orbit, Save. Expected: Alt+right-drag orbits and Shift+middle-drag does not.
8. Click a capture area with a plain left or right click. Expected: a message starting "Plain left and right clicks are reserved for selecting" appears and no chip is added.
9. Add `Shift+Middle` to Pan. Expected: Pan and Orbit both show a conflict, Save is disabled. Remove one chip: Save is enabled.
10. Edit fields, then Cancel. Expected: nothing changed.

## Files to read, in order
1. `src/canvas/camera.ts`: view animation (`setView`, `animateFrame`), the plan-view "up" vector, orbit and pan from a plan view.
2. `src/canvas/orbitCube.ts`: the cube scene, the 26 regions, picking, and the corner viewport drawing.
3. `src/canvas/Viewport.tsx`, `src/canvas/renderer.ts`: the cube is drawn after the main scene; a left press on a cube region runs `view.setOrientation` and never reaches the tools; a press in the box that misses the cube goes the normal way. The probe now reports the cube's regions and the snapped cursor for tests.
4. `src/features/view/commands.ts`: the view commands and their keys.
5. `src/ui/prefs/draft.ts`: the dialog's rules as pure functions (grid parsing, chord checks, conflicts).
6. `src/ui/prefs/GestureRow.tsx`, `src/ui/PreferencesDialog.tsx`, `src/ui/prefs/Preferences.module.css`: the dialog.
7. Tests: `orbitCube.test.ts`, `cameraView.test.ts`, `orientation.test.ts`, `draft.test.ts`, `PreferencesDialog.test.tsx`, `e2e/view.spec.ts`, `e2e/preferences.spec.ts`.

## Known limits
- The cube has no hover highlight and no drag-to-orbit; it only picks regions on click.
- The dialog's own "Close" button (from the dialog host) does the same as Cancel; I did not change the host.
- The face labels are drawn with a 2D canvas, so under unit tests (jsdom) the faces are plain colour. A unit test (`orbitCube.test.ts`, "face labels") checks the texture directions of every face from the geometry: side faces have up = +z, Top and Bottom have up = +y, none mirrored. The painted text itself is not checked.
- The Chromium and Firefox e2e runs were done here; the `chrome` channel project was not run.

## Fix round 1 (architect review of PR #21)
- Dialog texts: the note "These apply to this project and are remembered for new projects" (above units, grid and snap), "The mouse wheel always zooms" (gestures section), and for a gesture with no chips "<Name> has no mouse binding; use the orbit cube or the view shortcuts" instead of "Unbound". Look: `o p`, remove `Shift+Middle` from Orbit.
- Cube labels: each face reads upright and unmirrored from outside (sides up = +z, Top and Bottom up = +y). Look: click Right, Left, Back, Top, Bottom on the cube and read the labels in the cube.
- The refusal now starts with "Plain left and right clicks are reserved for selecting"; `chordFromPress` uses the keymap's `gestureChordFromEvent`.
- Cube hit area: only a press on a cube region is taken by the cube. A press in the 112x112 box that misses the cube goes the normal way.
- New tests: Save runs `prefs.apply` once with the whole draft; Esc after edits changes nothing; the real Shift+middle and Alt+right presses in the capture area are not scrolled or turned into menus (e2e); Viewport hit and miss cases; a release at another spot with no move tracks the release point (T9).
- T9 carry-forwards: a comment on the pending-press replay in `pointer.ts`; trailing space removed in `docs/tasks/t_d3b27731/TEST_HANDOFF.md`.
- Test only: `e2e/view.spec.ts` `clickRegion` now waits until the cube has drawn, which removed a Firefox race.
- Not tested: the label text drawn on the cube is checked only by the geometry test and by eye, not pixel by pixel.
