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
npm run e2e:chromium        # expected: all pass (navigation.spec.ts has 7 tests)
npm run e2e:firefox         # expected: all pass (headed under xvfb on Linux)
```
No pinned counts: pass means 0 failed.

## Cases
| # | What | How | Expected | AC |
|---|------|-----|----------|----|
| 1 | Default bindings | e2e "default bindings…" | Middle-drag: target moves, view direction and distance unchanged. Shift+middle: direction changes, distance to the pivot (the origin) unchanged. Ctrl+middle drag up: distance shrinks, direction unchanged | 1 |
| 2 | Wheel | e2e "the wheel zooms" | Wheel up: distance shrinks; wheel down: grows; direction unchanged | 1 |
| 3 | Pivot | `src/canvas/camera.test.ts` "orbit pivot" | Selection box centre, else model box centre, else origin | 2 |
| 4 | Rebinding | e2e "rebinding…" | After `prefs.setGestures` (orbit Alt+Right, pan Shift+Left, zoom Ctrl+Alt+Middle): each works, no context menu is shown (every `contextmenu` event has defaultPrevented), old middle bindings do nothing, and all of it holds after `page.reload()` | 3 |
| 5 | Click vs drag | e2e "Shift+Left pan: a click…" | Shift+left press, 2 px move, release: camera unchanged, `__solid.viewport().toolEvents.click` +1. A real Shift+left drag pans and adds no click | 4 |
| 6 | Grid size | e2e "the grid is drawn…", `grid.test.ts` | `viewport().gridSize` equals the project grid size and follows `grid.setSize`. Lines are one grid size apart. `snapPoint` returns the input unchanged when `snap` is false | 5 |
| 7 | Render on demand | e2e "render on demand…", `renderer.test.ts` | `viewport().frames` does not change for 700 ms idle; it rises after `view.zoomExtents`, then stops | 6 |
| 8 | Plain left/right | e2e "plain left and plain right…" | Camera unchanged; context menu prevented | R4.4 |
| 9 | View commands | `src/features/view/commands.test.ts` | home returns to (5,-7,5)→origin; zoomExtents frames the whole model (not the selection); empty model goes home | R4.3 |

## Edge cases to try by hand
- `npm run dev`, drag with the middle button over the canvas: no autoscroll icon; right-click shows no menu.
- Resize the window: canvas fills the area, grid is not stretched.
- Orbit to the extreme top and bottom: no flip.
- Press Escape-equivalent: alt-tab during a drag: the drag ends.

## Mutation checks the developer ran
Setting the drag threshold to 0, ignoring `snap`, or letting `invalidate` schedule a frame every call each fails a unit test.

## Notes
- Grid lines are cut into 10-cell segments: SwiftShader (headless Chromium) drew long lines crossing the camera plane wrongly. Do not "simplify" this.
- `e2e/smoke.spec.ts` now samples a 9x9 block (most common colour) because the grid may cross the centre pixel.
