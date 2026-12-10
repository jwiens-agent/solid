# solid

solid is a browser app for sketching rooms in 3D. It uses TypeScript, React, Three.js and Vite, and it runs in current Firefox and Chrome. All user actions are named commands, and the keyboard shortcut system lives in its own package, `packages/keymap` (`@solid/keymap`). The requirements are in `SPEC.md` and the plan is in `docs/PLAN.md`.

## Install

You need Node `^22.22.2 || ^24.15.0 || >=26.0.0` (this is `engines.node`; `.nvmrc` says 24, and CI runs Node 24 only).

```sh
npm ci
```

## Run

```sh
npm run dev       # dev server (Vite) with the app shell: toolbar, viewport, Inspector, status bar
npm run build     # builds the keymap package, then the app into dist/
npm run preview   # serves dist/ on http://localhost:4173
```

## Test

```sh
npm run typecheck      # tsc -b (project references: keymap, app, node tooling)
npm run lint           # ESLint + prettier --check
npm test               # Vitest, two projects: keymap (node) and app (jsdom)
npm run test:keymap    # the keymap project alone
npm run check:keymap   # A11: pack @solid/keymap, install it in a fresh folder, import it
npm run format         # prettier --write
```

`npm run build -w @solid/keymap && npm test -w @solid/keymap` works on its own, without the app. The package has its own `vitest.config.ts`, and `vitest` and `typescript` are its devDependencies.

## End-to-end tests (Playwright)

The e2e tests run against the production build (`vite build` + `vite preview` on port 4173), never the dev server.

```sh
mkdir -p ~/pwtmp && TMPDIR=~/pwtmp npx playwright install firefox chromium   # once; TMPDIR avoids a small /tmp
npm run e2e:firefox    # headed Firefox; on Linux without a display it wraps itself in xvfb-run -a
npm run e2e:chromium   # Playwright's bundled Chromium, headless
npm run e2e:chrome     # real Google Chrome, headless (used in CI)
```

Kill any `vite preview` still listening on port 4173 before a run. Each browser writes its own HTML report to `playwright-report/<project>/` and its traces to `test-results/<project>/` (both git-ignored), so running one browser never deletes another's report.

## CI

`.github/workflows/ci.yml` runs on pull requests to `main` only (not for changes that touch only `*.md` or `docs/`). One job, `ci`, runs typecheck, lint, unit tests, the build, `check:keymap`, then the Firefox and Chrome e2e tests.

## Layout

- `src/` is the app. `src/App.tsx` lays out the regions, and each region is its own component under `src/ui/` or `src/canvas/`.
- `packages/keymap/` is the standalone shortcut package. Nothing in it may import from the rest of solid (ESLint enforces this).
- `e2e/` has the Playwright specs. `scripts/` has the keymap standalone check and the Firefox wrapper.
- `src/model/ops.ts` has the pure edit operations (push a face, move, duplicate, add, delete, room properties, type overrides, site settings). `src/model/site.ts` has `normalizeNorthAngle` and `validateSite`. An operation that changes nothing returns the same model object; one that changes a room returns a new `rooms` array.
- `src/prefs/` is the user-preferences store: `schema.ts` (the `solid-prefs` v1 format, `parsePrefs`, `serializePrefs`), `gestures.ts` (pan, orbit and zoom defaults and the reserved-chord rule), `storage.ts` (`localStorage['solid.prefs.v1']`, saved whenever `state.prefs` changes) and `project.ts` (the new project's settings come from the preferences). It never touches `solid.keymap.v1`. A corrupt or unreadable store gives the defaults and one message through `ui.notify`; the status bar shows the latest message and `window.__solidNotices` lists all of them.
- `src/keyboard/` wires the keyboard to the registry (T8). `bindings.ts` is the binding store: `tableInputs()` takes each command's `keyContext` (default `global`) and `defaultKeys` from the registry, and `apply`, `export`, `import`, `resetAll` and `createDraft` keep the overrides in `localStorage['solid.keymap.v1']`. `dispatcher.ts` attaches `@solid/keymap` to the window, runs matches through `registry.run(..., 'keyboard')`, picks the contexts from `state.mode` and pauses while a dialog is open. `feedback.ts` holds the pending combo, last result and message for `ComboPanel` and `StatusBar`. The toolbar is built from the registry entries that have `toolbar`. In tests, `window.__solid.bindings` reads and sets the bindings.
- Commands for these live in `src/features/{prefs,grid,units}/commands.ts`: `prefs.open`, `prefs.apply`, `prefs.setGestures`, `prefs.resetGestures`, `grid.setSize`, `grid.toggleSnap` (`g s`), `units.toggle` (`u t`), `units.setIP`, `units.setSI`. Units, grid size and snap change the project and the preferences together and are not undo steps.
- `src/ui/shortcuts/` is the shortcut manager (T16), opened by `keymap.openManager` (`k m`). It edits a draft from `bindings.createDraft()`: list and search (by name, description or keys, or by capturing keys), add, remove, Reset and Reset all, export and import of `solid-keymap.json`, Save and Cancel. Every binding chip shows its context; the same keys on commands in different contexts show a "shared" marker, and the same keys twice in one context are a conflict that turns Save off. `contexts.ts` has the context labels, `model.ts` works out chips, shared markers and conflicts, and `useKeyCapture.ts` captures keys (the dispatcher is paused while a dialog is open). Save runs `keymap.apply { overrides }` (in `src/features/keymap/commands.ts`), which refuses bad key text with the format error and changes nothing. Plain Esc cancels a capture, so it cannot be recorded as a new shortcut (owner decision); a removed Esc shortcut comes back only through that command's Reset, Reset all, or by importing a file. Enter confirms a finished capture (adds the binding, or applies the keys as the search), Tab moves focus, and the Preferences link asks before it discards unsaved changes.
- `src/canvas/` is the 3D viewport: `camera.ts` (our own controller: pan, orbit about the selection/model/origin, zoom toward the cursor), `grid.ts` (grid and snapping), `pointer.ts` (gesture or tool routing, 4 px click rule, cursor ground point), `renderer.ts` (three.js, drawn on demand), `tools/` (tool interface, empty `select`). Gestures come from the preferences table. `orbitCube.ts` is the labelled orbit cube in the top-right corner (26 regions: 6 faces, 12 edges, 8 corners; a click runs `view.setOrientation`). View changes animate for 200 ms, at once under `prefers-reduced-motion`; a straight-down or straight-up view has north (+y) up on screen. The view commands (`view.home`, `view.zoomExtents`, `view.setOrientation`, `view.top/bottom/front/back/left/right` on `v t/u/f/k/l/r`, `view.orbitToSelection` on `f`, `view.home` on `v h`) are in `src/features/view/commands.ts`. Tests read `__solid.camera()` (with `up` and `animating`) and `__solid.viewport()` (frames drawn, grid size, tool event counts, the cube's regions, the snapped cursor).
- **Surface drag and nudge (T13).** In the select tool, press a surface that is already selected and drag to push it along its normal; the preview is drawn but not stored, and release runs one `surface.push` (one undo step). Esc during the drag cancels it. Arrow keys nudge by one grid step and Shift+arrow by ten (`nudge.*`, `src/features/nudge/commands.ts`): with any room selected the rooms move in plan, otherwise each selected surface is pushed (Up/Right out, Down/Left in). `surface.push { roomId, face, distance }` is in `src/features/surface/commands.ts`; with no arguments it pushes the selected surfaces out one step. Picking, the draw box and the drag share one ray host (`src/canvas/picking.ts`), and `pointer.ts` sends a press's moves to the tool that owns it. Tests read `__solid.dragPreview()`.
- `src/ui/PreferencesDialog.tsx` and `src/ui/prefs/` are the Preferences dialog (`o p`): units, grid size, snap and mouse-gesture chips with a capture area. Fields edit a draft; Save runs `prefs.apply` once, Cancel changes nothing. Plain left and right chords are refused; a chord on two gestures disables Save.
