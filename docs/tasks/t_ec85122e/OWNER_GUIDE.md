# Owner guide: T33 Orthographic projection

## What changed and why
The 3D view can now draw in **orthographic** projection: parallel lines stay parallel and the same length is the same size on screen near or far. Press **Ctrl+Shift+O** (Control on a Mac, not Cmd) or the toolbar button (it reads *Perspective* or *Orthographic*). The switch is immediate, and the point you look at keeps its place and scale. Pan, orbit, zoom, the orbit cube, framing, picking, drawing a box, dragging a surface and the paste ghost all work in both. The choice is a preference: it survives a reload and is never saved in a project file. Old preferences load unchanged.

## Run it
`npm run dev`, open the page, load `e2e/fixtures/rooms-50.solid.json` with Open, or draw a few boxes.

## Manual checks
1. Click the toolbar button "Perspective": it changes to "Orthographic" and is shown pressed; the picture changes at once with no flight. The scale at the target plane stays the same (things nearer or farther no longer shrink or grow with distance).
2. Press Ctrl+Shift+O: back to perspective. Press again: orthographic.
3. In orthographic: middle-drag pans, Shift+middle-drag orbits, the wheel zooms (with or without Ctrl) toward the pointer, Ctrl+middle-drag zooms. Zoom extents fits everything; Frame selection (F) frames the selection.
4. Click the orbit cube's Top face: you look straight down and see the roofs. Bottom shows the floors. Click a wall in each named view: the nearest room is selected.
5. Press B in a top view and draw a box; drag a surface; copy and Ctrl+Shift+V to see the ghost follow the pointer.
6. Reload: the projection is still the one you chose.
7. Save a project and open the file in a text editor: no word "projection" appears.
8. Open Shortcuts: "Toggle perspective / orthographic" is listed with Ctrl+Shift+O.

## Files worth reading, in order
1. `src/canvas/camera.ts`: projection, ortho extents, 2 km standoff, framing.
2. `src/canvas/renderer.ts`: two cameras, `activeCamera`.
3. `src/canvas/picking.ts`, `pointer.ts`, `sceneSync.ts`: camera-type-independent rays and zoom anchor.
4. `src/canvas/Viewport.tsx`: reads the camera at call time; the test projector uses `activeCamera`.
5. `src/features/view/commands.ts`: `view.toggleProjection`.
6. `src/core/state.ts`, `src/prefs/schema.ts`, `src/features/prefs/commands.ts`: `projection` in prefs (still v1).
7. `src/core/command.ts`, `src/ui/Toolbar.tsx`: general `toolbar.label` / `toolbar.pressed`.
8. Tests: `src/canvas/ortho.test.ts`, `src/prefs/projection.test.ts`, `src/features/view/projection.test.tsx`, `e2e/ortho.spec.ts`.

## Known limits
- Firefox could not be run in the sandbox; exact-head CI covers it.
- Some older e2e specs (shortcut-manager) fail in the sandbox at random from browser crashes and pass alone; they do not touch this change.
- User-facing text for the main guide is in `GUIDE_NOTES.md` (T37 merges it).
