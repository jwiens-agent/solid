# T29: Shared e2e helpers and test probes

This is test infrastructure. Nothing you can see in the app changes.

## What changed and why

Phase 2 runs several e2e tasks side by side. They would all edit the same hook file and each copy the
same "click a wall" code. T29 puts those shared pieces in one place first:

- `window.__solid.probe(name, ...args)` calls a named test probe. Probes are registered with
  `registerProbe` in `src/testing/probes.ts`; an unknown name throws a clear error.
- `window.__solid.screenOf(point)` gives the screen position of any world point, using the same
  code as `screenPoint(roomId, face)`.
- `e2e/helpers/canvas.ts` (click, pick a surface or room, drag, run a command, set a view) and
  `e2e/helpers/names.ts` (the accepted names of a surface) are shared by all e2e specs.
- `pickSurface` selects a surface with one click, or two when the first click picks the room (the Phase 2 rule).
- Eleven Phase 1 specs now use these helpers. What they test did not change.

## Run it

```
npm ci
npx vitest run src/testing          # probe and screenOf unit tests
npm run e2e:chromium -- e2e/helpers.spec.ts
npm run e2e:firefox -- e2e/helpers.spec.ts
```

Expected: all tests pass (5 helper tests per browser).

## Manual checks

1. Run the commands above. Expected: green.
2. Open the app with `npm run dev`, draw a room, then in the browser console run
   `__solid.screenOf({x:0,y:0,z:0})`. Expected: `{x, y}` pixel numbers inside the canvas. A point in front of the camera but off the canvas gives out-of-canvas coordinates (not `null`). `null` means no viewport is mounted, or the point is behind the camera or beyond the near or far plane.
3. Run `__solid.probe('nope')`. Expected: an error `unknown probe "nope"; registered probes: ...`.

## Files to read, in order

1. `src/testing/probes.ts`: the probe registry.
2. `src/testing/hook.ts`: `screenOf`, `probe`, and `screenPoint` now built on `screenOf`.
3. `src/testing/probes.test.ts`: the unit tests (including the 0.5 px comparison with three.js).
4. `e2e/helpers/canvas.ts` and `e2e/helpers/names.ts`: the helpers.
5. `e2e/helpers.spec.ts`: uses each helper once.
6. The diffs of the moved specs (list in `TEST_HANDOFF.md`).

## Known limits

- `screenOf` and `screenPoint` use one projector that the viewport registers (a few seam lines in
  `src/canvas/Viewport.tsx` and `sceneSync.ts`, no product behaviour change). The test hook builds no camera.
  T33 will point it at the active camera.
- `surfaceLabel` accepts both the compass names and the D55 names until T31 tightens it.
- Firefox could not run in the developer sandbox; Firefox results come from CI.
