# solid

solid is a browser app for sketching rooms in 3D. It uses TypeScript, React, Three.js and Vite, and it runs in current Firefox and Chrome. All user actions are named commands, and the keyboard shortcut system lives in its own package, `packages/keymap` (`@solid/keymap`).

You draw box rooms on a grid, stack them and put them side by side. solid types every surface (floor, roof, external wall, internal wall, ceiling) and works out what each one faces (outdoors, ground or another room). It is the geometry front end for a later building-load calculation. Phase 1 covers drawing, editing, the Inspector, copy and paste, the shortcut manager, mouse gestures, preferences, and save and open. It does no load calculation yet.

Phase 2 (editing fixes) adds room-first selection (click a room, then a surface; Esc steps up), room drag in straight-on views, a perspective/orthographic toggle (`Control+Shift+O` on a Mac), the Parts list with hover highlight for partly shared surfaces, generic surface names (Floor 1, Wall 1 to 4, Roof 1 or Ceiling 1), and moves that land on grid lines, with Snap selection to grid (`Control+Shift+G`).

## Documents

- [docs/OWNER_GUIDE.md](docs/OWNER_GUIDE.md): how to use solid. Start here.
- [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md): the Phase 1 acceptance walk (A1 to A14) and the Phase 2 acceptance (P2-1 to P2-8), the test results behind them, and the owner's checklists for the Mac.
- [SPEC.md](SPEC.md) has the requirements. [docs/PLAN.md](docs/PLAN.md) has the plan and the decisions.
- [docs/ENERGYPLUS_INTERFACE.md](docs/ENERGYPLUS_INTERFACE.md): what a later EnergyPlus export needs from solid's model.
- [docs/FLUID_INTERFACE.md](docs/FLUID_INTERFACE.md): what solid and the fluid project need from each other.
- [packages/keymap/README.md](packages/keymap/README.md): the standalone shortcut package.
- `docs/tasks/<card>/`: the owner guide and test report of each task.

## Requirements

- Node `^22.22.2 || ^24.15.0 || >=26.0.0` (this is `engines.node`; `.nvmrc` says 24, and CI runs Node 24 only).
- npm (it comes with Node). Nothing is installed outside the project: every dependency goes in `package.json` and `npm ci` puts it in `node_modules/`.
- A current Firefox or Chrome to use the app. The e2e tests download their own browsers (see below).

## Install

```sh
npm ci
```

## Run

```sh
npm run dev       # dev server (Vite) with the app shell: toolbar, viewport, Inspector, status bar
npm run build     # builds the keymap package, then the app into dist/
npm run preview   # serves dist/ on http://localhost:4173
```

Open the address that `npm run dev` prints (usually http://localhost:5173). Then read `docs/OWNER_GUIDE.md`.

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

Sandbox notes (the agent sandbox is a Linux container with no display and a small `/tmp`):

- Put `TMPDIR` under your home folder for installs and runs (`TMPDIR=~/pwtmp`), because `/tmp` is only 512 MB.
- Firefox needs WebGL, so it runs headed. `npm run e2e:firefox` wraps itself in `xvfb-run -a` when there is no display. Chromium runs headless.
- Install nothing system-wide. `npx playwright install` puts the browsers in your home folder.
- If port 4173 is busy and you cannot free it, copy `playwright.config.ts` to a file in the repo root (for example `playwright.port.config.ts`; do not commit it), change the port in it (in `baseURL`, the web server `command` and its `url`), and run `npm run e2e:firefox -- -c playwright.port.config.ts` (or `npm run e2e:chromium -- -c playwright.port.config.ts`). A copy outside the repo breaks `testDir` and the web server's working folder, and running `npx playwright` directly skips the xvfb wrapper.

Writing a new e2e spec: read canvas state (camera, cursor, ghost, frames) with the poll rule in `docs/PLAN.md` §3.7 (D48). Poll for up to 10 s, and move the mouse again when the cursor read is null. One single read is flaky under software WebGL. A wrong value must still fail when the poll times out.

## CI

`.github/workflows/ci.yml` runs on pull requests to `main` only (not for changes that touch only `*.md` or `docs/`). One job, `ci`, runs typecheck, lint, unit tests, the build, `check:keymap`, then the Firefox and Chrome e2e tests.

## Layout

- `docs/` has the guides and the plan. [docs/ENERGYPLUS_INTERFACE.md](docs/ENERGYPLUS_INTERFACE.md) and [docs/FLUID_INTERFACE.md](docs/FLUID_INTERFACE.md) describe the two later handoffs: the EnergyPlus export and the exchange with the fluid project.
- `src/` is the app. `src/App.tsx` lays out the regions, and each region is its own component under `src/ui/` or `src/canvas/`.
- `packages/keymap/` is the standalone shortcut package. Nothing in it may import from the rest of solid (ESLint enforces this).
- `e2e/` has the Playwright specs. `scripts/` has the keymap standalone check and the Firefox wrapper.
- `src/model/ops.ts` has the pure edit operations (push a face, move, duplicate, add, delete, room properties, type overrides, site settings). `src/model/site.ts` has `normalizeNorthAngle` and `validateSite`. An operation that changes nothing returns the same model object; one that changes a room returns a new `rooms` array.
- `src/prefs/` is the user-preferences store: `schema.ts` (the `solid-prefs` v1 format, `parsePrefs`, `serializePrefs`), `gestures.ts` (pan, orbit and zoom defaults and the reserved-chord rule), `storage.ts` (`localStorage['solid.prefs.v1']`, saved whenever `state.prefs` changes) and `project.ts` (the new project's settings come from the preferences). It never touches `solid.keymap.v1`. Preferences saved before the ground modifier existed may bind a camera gesture to `Alt+Left`, the default for "Draw box on the ground" (D46): the load then keeps every override, leaves that gesture unbound (`drawOnGround: []`), shows one message, and writes nothing; the next preference change saves the record. A corrupt or unreadable store gives the defaults and one message through `ui.notify`; the status bar shows the latest message and `window.__solidNotices` lists all of them.
- `src/keyboard/` wires the keyboard to the registry (T8). `bindings.ts` is the binding store: `tableInputs()` takes each command's `keyContext` (default `global`) and `defaultKeys` from the registry, and `apply`, `export`, `import`, `resetAll` and `createDraft` keep the overrides in `localStorage['solid.keymap.v1']`. `dispatcher.ts` attaches `@solid/keymap` to the window, runs matches through `registry.run(..., 'keyboard')`, picks the contexts from `state.mode` and pauses while a dialog is open. `feedback.ts` holds the pending combo, last result and message for `ComboPanel` and `StatusBar`. The toolbar is built from the registry entries that have `toolbar`. In tests, `window.__solid.bindings` reads and sets the bindings.
- Commands for these live in `src/features/{prefs,grid,units}/commands.ts`: `prefs.open`, `prefs.apply`, `prefs.setGestures`, `prefs.resetGestures`, `grid.setSize`, `grid.toggleSnap` (`g s`), `units.toggle` (`u t`), `units.setIP`, `units.setSI`. Units, grid size and snap change the project and the preferences together and are not undo steps.
- `src/ui/shortcuts/` is the shortcut manager (T16), opened by `keymap.openManager` (`k m`). It edits a draft from `bindings.createDraft()`: list and search (by name, description or keys, or by capturing keys), add, remove, Reset and Reset all, export and import of `solid-keymap.json`, Save and Cancel. Every binding chip shows its context; the same keys on commands in different contexts show a "shared" marker, and the same keys twice in one context are a conflict that turns Save off. `contexts.ts` has the context labels, `model.ts` works out chips, shared markers and conflicts, and `useKeyCapture.ts` captures keys (the dispatcher is paused while a dialog is open). Save runs `keymap.apply { overrides }` (in `src/features/keymap/commands.ts`), which refuses bad key text with the format error and changes nothing. Plain Esc cancels a capture, so it cannot be recorded as a new shortcut (owner decision); a removed Esc shortcut comes back only through that command's Reset, Reset all, or by importing a file. Enter confirms a finished capture (adds the binding, or applies the keys as the search), Tab moves focus, and the Preferences link asks before it discards unsaved changes.
- `src/canvas/` is the 3D viewport: `camera.ts` (our own controller: pan, orbit about the selection/model/origin, zoom toward the cursor), `grid.ts` (grid and snapping), `pointer.ts` (gesture or tool routing, 4 px click rule, cursor ground point), `renderer.ts` (three.js, drawn on demand), `tools/` (tool interface, empty `select`). Gestures come from the preferences table. `orbitCube.ts` is the labelled orbit cube in the top-right corner (26 regions: 6 faces, 12 edges, 8 corners; a click runs `view.setOrientation`). View changes animate for 200 ms, at once under `prefers-reduced-motion`; a straight-down or straight-up view has +y up on screen. The view commands (`view.home`, `view.zoomExtents`, `view.setOrientation`, `view.top/bottom/front/back/left/right` on `v t/u/f/k/l/r`, `view.orbitToSelection` on `f`, `view.home` on `v h`) are in `src/features/view/commands.ts`. Tests read `__solid.camera()` (with `up` and `animating`) and `__solid.viewport()` (frames drawn, grid size, tool event counts, the cube's regions, the snapped cursor).
- `src/ui/PreferencesDialog.tsx` and `src/ui/prefs/` are the Preferences dialog (`o p`): units, grid size, snap and mouse-gesture chips with a capture area. Fields edit a draft; Save runs `prefs.apply` once, Cancel changes nothing. Plain left and right chords are refused; a chord on two gestures disables Save.
