# T11 owner guide: Draw box and room rendering

Kanban card: t_61b3e93a

## What changed and why

You can now draw rooms. Press `b` (or click **Draw box** in the toolbar), click two corners on the grid, type a height such as `12'` and press Enter. The room appears in colour by surface type: floor brown, external wall blue, internal wall green, ceiling yellow, roof red. A small legend sits over the viewport. The types come from the surface model (T7), so when you draw a room beside another the touching walls turn green by themselves, and a room started on a roof stacks and turns the roof below into a ceiling. Esc cancels. One draw is one undo step.

## Run it

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_61b3e93a
npm ci && npm run dev
```

## Manual checks

1. Press `b`, click the first corner, move the mouse to see the white preview, click the second corner: the second click places the second corner and opens the height field (default 10' in IP, 3.05 m in SI). Type `12'`, then a third click (or Enter) confirms. A blue-walled, red-roofed room appears.
2. Draw a second room touching the first one's wall: both shared walls go green.
3. Press `b`, click on the first room's roof (works from the orbit view too), pick a second point on the roof: the new room sits on top and the lower roof turns yellow (ceiling).
4. Press `b`, click once, press Esc: nothing is added. Ctrl+Z after a draw removes the room; Ctrl+Y restores it.
5. Type `0` or `abc` as the height: a red message appears and nothing is added.
6. Click the toolbar button instead of `b`: same behaviour.
7. In the browser console `__solid.surfaces()` lists every surface with its type and `violations: []`.

## Files to read, in order

1. `src/features/room/commands.ts` : the `room.drawBox` command (no args: activate tool; with args: add a room in one undo step).
2. `src/canvas/tools/drawBox.ts` : the tool (gesture steps, roof detection, height parsing, Esc).
3. `src/ui/HeightPrompt.tsx` : the height field.
4. `src/canvas/sceneSync.ts` : room meshes, colours, override marker, preview, `screenPoint`.
5. `src/canvas/Legend.tsx` : the legend.
6. `src/canvas/pointer.ts` : round 1: a press keeps the tool that got its down; up, click and cancel go to it. `src/canvas/Viewport.tsx`, `src/testing/hook.ts` : small wiring; the hook gains `surfaces()`, `screenPoint()` and `drawPreview()`.
7. Tests: `pointer.test.ts`, `drawBox.test.ts`, `sceneSync.test.tsx`, `commands.test.ts`, `e2e/draw.spec.ts`.

## Known limits

- The first press picks the work plane from the nearest face under the pixel: a roof that nothing hides gives that roof (stacking); a wall of a taller room in front, or no room, gives the ground. At an edge, the visible face under the pixel decides, and the preview shows the base right away.
- Roofs only; there is no way to draw on a wall.
- Rooms are named "Room N" for now. The override marker is built but nothing sets overrides until T13.
- Fine pixel colour is checked in e2e with a 5×5 majority sample; antialiased edges are not checked.
- `README.md` was not changed.

## Round 1 changes (architect review)

- Leaving the draw box tool in any way (toolbar Select, another tool, Esc) now drops a half-made gesture; it can no longer come back stale. Manual check: press `b`, click one corner, click the toolbar **Select**, press `b`, click once: no height field opens and no preview from the old corner shows.
- The SI default height is 3.05 m (10 ft), as in the spec.
- A press belongs to the tool that received its down, even if the tool changes during the press (`pointer.ts`).
- The first-corner pick finds the nearest face of every room, so a taller room's wall in front of a lower roof gives the ground. Manual check: put a tall room beside a low one, orbit so the tall wall hides part of the low roof, press `b` and click on that wall: the preview sits on the ground.
