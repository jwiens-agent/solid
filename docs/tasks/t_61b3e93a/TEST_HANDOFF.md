# T11 test handoff: Draw box and room rendering

Branch `feat/t11-draw-box`, card t_61b3e93a.

## Setup

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_61b3e93a
npm ci
export TMPDIR=$HOME/tmp && mkdir -p $TMPDIR
```

## Full suite

- `npm run typecheck && npm run lint` : no output errors.
- `npm test` : **80 files, 1407 tests pass**.
- `npm run e2e:chromium` : **84 pass** (11 are `e2e/draw.spec.ts`).
- `npm run e2e:firefox` : **62 pass** (headed; wraps itself in xvfb on Linux).
- The AC3 colour test read a wrong pixel once in a full Firefox run (passed on rerun alone and with the draw specs); rerun it if it fails.
- If port 4173 is taken, copy `playwright.config.ts` to a temporary config with another port; do not commit it.

## Cases (all in `e2e/draw.spec.ts` unless noted)

| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| 1 | Draw a room | Top view, `b`, click two grid points, type `12'` in the height field, Enter | One room, snapped corners, `height` 3.6576, base 0. `__solid.surfaces()`: bottom `floor`/`ground`, top `roof`/`outdoors`, four walls `externalWall`/`outdoors`; `violations` is `[]`. Tool returns to `select` | AC1 |
| 2 | Shared wall | Draw A, then B so B's west wall touches A's east wall | A east and B west are `internalWall`, boundary `surface`, partners of each other; the other walls stay external | AC2 |
| 3 | Stack | Press `b`, click on A's roof, click a second point on the roof, height `8` | New room base = A's top; A's top is `ceiling`/`surface`, partner of the new room's bottom (`floor`/`surface`); new top is `roof`/`outdoors`; no violations | AC2 |
| 4 | Colours | Rooms added with `room.drawBox` args; per type read the canvas pixel at `__solid.screenPoint(roomId, face)` with `readPixels` | Roof, ceiling, floor, external wall, internal wall each match the colour in `SURFACE_COLORS` (±4 per channel) | AC3 |
| 5 | Esc | `b`, one click, Esc; and `b`, two clicks, Esc in the height field | Tool back to `select`, no room, `edit.undo` does not run | AC4 |
| 6 | Undo/redo | Draw one room, Ctrl+Z, Ctrl+Y, Ctrl+Z | 0 rooms, 1 room (height 3.6576), 0 rooms; then undo is disabled (one draw is one step) | AC4 |
| 7 | Toolbar | Click the `Draw box` button (`[data-command="room.drawBox"]`), draw, then press `b` | Tool becomes `drawBox` each time; command log sources are `toolbar`, `mouse`, `keyboard` | AC5 |
| 8 | Refused height | Draw two corners, type `bv t` (nothing may trigger a shortcut), Enter | `height-error` shows, no room, tool stays `drawBox`; then `9`, Enter adds a room of 9 ft | edge |
| 9 | Legend | Load app | `[data-testid=legend]` has 5 rows | R5.1 |

Unit tests: `src/canvas/tools/drawBox.test.ts`, `src/canvas/sceneSync.test.tsx`, `src/features/room/commands.test.ts`.

## Edge cases worth trying by hand

- Height `0`, `-3` and `abc` are refused with an alert and the prompt stays open.
- A press exactly on a room's edge counts as on its roof (stacking). A drag-press (press, move more than 4 px, release) makes the footprint in one gesture.
- Zero width or depth corners are ignored. Right button does not draw.
- `room.drawBox` with bad args (`{}`, width 0, NaN) returns `bad-args` and changes nothing.
- Undo/redo while drawing is not possible (commands run only in idle mode).

## Notes

Rooms are named "Room 1", "Room 2"... (T14 will rename). `screenPoint` was added in T11 (not T12) because AC3 needs it.

## Round 1 cases

| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| 10 | Stale gesture, first corner | `b`, one click, move, click toolbar Select (`[data-command="tool.select"]`) | `__solid.drawPreview()` is `{phase:'idle',preview:false}`; then `b` and one click gives phase `second`, no height prompt, no room | M1 |
| 11 | Stale gesture, height phase | `b`, two clicks, toolbar Select | `height-prompt` gone, preview false, no room | M1 |
| 12 | Height typed with real keys | Cases 1 and 8 | Pass using `keyboard.type` (select-all, then type; no `fill`) | — |
| 13 | Unit tests | `drawBox.test.ts`, `pointer.test.ts` | SI default `3.05 m`; leaving the tool resets the gesture; a tool whose down switches tool does not get up/click/cancel sent to the new tool; a taller wall hiding a lower roof gives the ground, an unhidden roof (edges included) stacks | D1, D2, M1, R5.1 |

The edge case "a press exactly on a room's edge counts as on its roof" now reads: only when that roof is the nearest face under the pixel.

## Round 1 follow-up: AC3 pixel read made deterministic
The AC3 test in e2e/draw.spec.ts now polls (expect.poll, 10 s) the face screen point and the pixel together until the expected colour shows, instead of reading once after the view change. Check: `xvfb-run -a npx playwright test e2e/draw.spec.ts --project=firefox --repeat-each=10 -g AC3` passes 10 of 10. Full Firefox and Chromium e2e: 84/84 each.
