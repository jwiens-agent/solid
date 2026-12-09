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

1. Press `b`, click two grid points, see the white preview, click again for the height field (default 10'). Type `12'`, Enter. A room with a blue-walled, red-roofed box appears.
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
6. `src/canvas/Viewport.tsx`, `src/testing/hook.ts` : small wiring; the hook gains `surfaces()` and `screenPoint()`.
7. Tests: `drawBox.test.ts`, `sceneSync.test.tsx`, `commands.test.ts`, `e2e/draw.spec.ts`.

## Known limits

- The first press on a room's roof (including its edge) picks that roof as the work plane; there is no way yet to draw on the ground *under* a room's footprint from above.
- Roofs only; the work plane is the top of the nearest room under the cursor.
- Rooms are named "Room N" for now. The override marker is built but nothing sets overrides until T13.
- Fine pixel colour is checked in e2e with a 5×5 majority sample; antialiased edges are not checked.
- `README.md` was not changed.
