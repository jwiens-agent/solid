# T9 test handoff: canvas, grid, camera navigation

Branch `feat/t9-canvas-camera`. Z is up; the ground is z = 0.

## Setup
```
export TMPDIR=$HOME/tmp     # only if /tmp is small
npm ci --no-audit --no-fund
```

## Run everything
```
npx tsc -b && npm run lint
npm test                    # expected: every test file passes, 0 failures
npm run e2e:chromium        # expected: all pass 
npm run e2e:firefox         # expected: all pass (headed; on Linux: xvfb-run -a npm run e2e:firefox)
```
No pinned counts: pass means 0 failed.

## Cases
| # | What | How | Expected | AC |
|---|------|-----|----------|----|
| 1 | Default bindings | e2e "default bindings…" | Middle-drag: target moves, view direction and distance unchanged. Shift+middle: direction changes, distance to the pivot (the origin) unchanged. Ctrl+middle drag up: distance shrinks, direction unchanged | 1 |
| 2 | Wheel | e2e "the wheel zooms" | Wheel up: distance shrinks; wheel down: grows; direction unchanged | 1 |
| 3 | Pivot | `src/canvas/camera.test.ts` "orbit pivot" | Union of selected items' boxes (a face is its own box: top face of a 4x4x3 room at the origin gives (2, 2, 3); mixed room+face gives the union centre), else model box centre (also when the selected room is missing), else origin | 2 |
| 4 | Rebinding | e2e "rebinding…" | After `prefs.setGestures` (orbit Alt+Right, pan Shift+Left, zoom Ctrl+Alt+Middle): each works, no context menu is shown (every `contextmenu` event has defaultPrevented), old middle bindings do nothing, and all of it holds after `page.reload()` | 3 |
| 5 | Click vs drag | e2e "Shift+Left pan: a click…" | Shift+left press, 2 px move, release: camera unchanged, `__solid.viewport().toolEvents.click` +1. A real Shift+left drag pans and adds no click | 4 |
| 6 | Grid size | e2e "the grid is drawn…", `grid.test.ts` | `viewport().gridSize` equals the project grid size and follows `grid.setSize`. The e2e also reads canvas pixels: the middle of the canvas has non-background (grid) pixels, before and after `grid.setSize`; it fails if the grid is not in the scene. Lines are one grid size apart. `snapPoint` returns the input unchanged when `snap` is false | 5 |
| 7 | Render on demand | e2e "render on demand…", `renderer.test.ts` | The frame count settles (polled until unchanged for 5 samples); it rises after `view.zoomExtents`, then settles again. The manual-scheduler unit test is the deterministic idle check | 6 |
| 8 | Plain left/right | e2e "plain left and plain right…" | Camera unchanged; context menu prevented | R4.4 |
| 10 | Ground point | `src/canvas/pointer.test.ts` "one snapped ground point" | (a) snap on: click `ground` equals `pointerTracker.current()` and is on the grid; (b) snap off: both equal the raw hit, off the grid; (c) with a stationary cursor, `current()` follows a pan, a wheel zoom, a `gridSize` change and snap off without another move; the zoom anchor stays unsnapped | R4.1, R4.5 |
| 11 | Zoom extents fits | `src/canvas/camera.test.ts` "frameBounds keeps every corner" | At aspects 0.5, 1 and 2 all 8 corners of a 44x4x3 m box project inside NDC [-1, 1] | R4.3 |
| 9 | View commands | `src/features/view/commands.test.ts` | home returns to (5,-7,5)→origin; zoomExtents frames the whole model (not the selection); empty model goes home | R4.3 |
| 12 | Press/release with no prior move | `src/canvas/Viewport.test.tsx` (mounted viewport, stubbed renderer) | Pointerdown+pointerup at one point, snap on, no move before: the tool's down, up and click `ground` all deep-equal `pointerTracker.current()` and lie on the grid. A captured drag that moves/ends outside the canvas: `current()` is null; a move back inside tracks again | R4.1, R4.5 |
| 13 | Zoom extents beyond 2 km | `src/features/view/commands.test.ts` "beyond the 2 km gesture limit" | Two rooms spanning 1,200 m, viewport aspect 0.5, `view.zoomExtents`: every AABB corner within NDC [-1, 1] on both axes and distance > 2000. From that pose one `zoomAt(0.8)` gives distance x 0.8 (no jump to 2000); `zoomAt(1.25)` leaves it unchanged. Existing clamp tests still hold for the normal range | R4.3 |

## Edge cases to try by hand
- `npm run dev`, drag with the middle button over the canvas: no autoscroll icon; right-click shows no menu.
- Resize the window: canvas fills the area, grid is not stretched.
- Orbit to the extreme top and bottom: no flip.
- Press Escape-equivalent: alt-tab during a drag: the drag ends.

## Mutation checks the developer ran
Round 1: fitting to the vertical FOV only fails the aspect test; using the room box for faces fails the pivot tests; not snapping in `createGroundResolver` fails the ground tests (a) and (c); commenting out `scene.add(grid)` fails the AC5 pixel check in Chromium. Setting the drag threshold to 0, ignoring `snap`, or letting `invalidate` schedule a frame every call each fails a unit test.

## Notes
- Grid lines are cut into 10-cell segments: SwiftShader (headless Chromium) drew long lines crossing the camera plane wrongly. Do not "simplify" this.
- `e2e/smoke.spec.ts` now samples a 9x9 block (most common colour) because the grid may cross the centre pixel.

Round 2 mutation checks: removing the tracker update in down/up fails test 12; tracking an off-canvas position instead of clearing fails test 12; clamping `frameBounds` to `MAX_DISTANCE` fails test 13 (both); capping `zoomAt` at `MAX_DISTANCE` only fails the smooth zoom test of 13.
