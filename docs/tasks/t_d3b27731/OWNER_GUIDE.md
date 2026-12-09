# T9: a 3D canvas you can move around in

## What changed and why
The viewport is no longer an empty cleared canvas. It now draws a ground grid at the project's grid size and lets you navigate. Pan, orbit and zoom come from your gesture bindings (Preferences), not from fixed code. Defaults: middle-drag pans, Shift+middle-drag orbits, Ctrl+middle-drag zooms, and the wheel always zooms toward the cursor. Plain left and plain right are never navigation. The orbit turns about the centre of the selected items' box (a selected face counts as that face, not its whole room), else of the model, else the origin. The viewport renders no new viewport frames while idle: a frame is drawn only when something changes.

Fix round 1: the cursor's ground point is now one snapped point shared by tools and the cursor tracker, and it is re-worked from the current camera and grid whenever it is read. Zoom to extents now fits the narrower side of the window.

## Run it
```
npm ci && npm run dev
```
Open the URL. You should see a grid in perspective.

## Manual checks
1. Middle-drag: the view slides. Expected: the grid moves with the mouse.
2. Shift+middle-drag: the view turns about the origin (empty model); the grid never flips over the top. With a room face selected, it turns about that face's centre.
3. Ctrl+middle-drag up/down, or the wheel: moves toward/away from the point under the cursor.
4. Right-click on the canvas: no browser menu.
5. In the browser console: `__solid.run('prefs.setGestures', {gesture:'pan', chords:['Shift+Left']})` then Shift+left-drag pans; a Shift+left click without moving does nothing to the camera. `__solid.camera()` shows the pose; `__solid.viewport()` shows frames and tool events.
6. `__solid.run('view.home')` and `__solid.run('view.zoomExtents')` return the view. Zoom to extents on a long model keeps all of it on screen even in a narrow window. Zoom extents frames even very large models (over 2 km). Wheel zoom-out stops at 2 km or at the framed distance, whichever is larger; use zoom extents to get back out after zooming in.
7. `__solid.viewport().frames` stays constant while you leave the page alone (the viewport renders no new frames while idle).

## Files to read, in order
1. `src/canvas/camera.ts`: our own camera controller (pan, orbit, zoom, pivot from selected rooms and faces, home, frame to the viewport aspect). No WebGL, so it is unit tested.
2. `src/canvas/grid.ts`: the grid drawing, and `snapValue`/`snapPoint`.
3. `src/canvas/pointer.ts`: turns pointer events into gestures or tool events (the 4 px click rule), plus `createGroundResolver` (the one snapped ground projection) and the cursor tracker that re-projects when read.
4. `src/canvas/renderer.ts`: the three.js renderer and the on-demand frame loop.
5. `src/canvas/Viewport.tsx`: wires events, gestures table and the renderer together.
6. `src/canvas/tools/`: the tool interface and an empty `select` tool.
7. `src/features/view/commands.ts`: `view.home`, `view.zoomExtents`.
8. `src/testing/hook.ts`: `camera()` and `viewport()` for tests.
9. `e2e/navigation.spec.ts`: the browser tests (Chromium and Firefox).

## Known limits
- The select tool does nothing yet (T11+). The orbit cube and animated view changes are T10.
- Verified here in headless Chromium (SwiftShader) and headed Firefox under Xvfb (llvmpipe) only; not on a real GPU or Safari.
- Grid lines are drawn in 10-cell pieces to work around a software-renderer bug.
- `e2e/smoke.spec.ts` changed to sample a pixel block, since the grid can cross the centre.
- Touch and trackpad pinch are not specially handled; the wheel path covers pinch on most trackpads.
