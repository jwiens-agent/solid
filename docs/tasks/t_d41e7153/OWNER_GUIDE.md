# T18 owner guide: responsiveness with 50 rooms

## What changed and why

I built a 50-room test project and measured how fast solid reacts to the mouse and keyboard with it. Nudging a room was slow: every nudge threw away and rebuilt the pictures of all 50 rooms. Now only the rooms that changed are rebuilt. A nudge dropped from about 80 ms to about 3 ms in my sandbox. Dragging a wall and moving the paste preview of 10 rooms were already fast (under 3 ms). Orbiting is still choppy in my sandbox, but the sandbox is also choppy with only 2 rooms (it renders in software), so I cannot say from here whether the Mac is fine. That is your check (AC4).

## Run it on the Mac

From `/Users/jwiens/hermes-workspace/repos/solid`:

```
npm ci
npm run build && npm run preview
```

Open http://localhost:4173, use the toolbar "Open project" button (or Ctrl+O) and choose `e2e/fixtures/rooms-50.solid.json` (25 rooms on each of 2 floors).

## Manual checks (AC4, no visible lag in Firefox and Chrome)

1. Press `f` (frame everything). Expect all 50 rooms in view.
2. Orbit with Shift + middle mouse drag, pan with middle drag, zoom with Ctrl + middle drag. Expect smooth movement. Tell me if it stutters.
3. Click a room, press an arrow key repeatedly (hold Shift for big steps). Expect the room to follow each press with no lag. Press Ctrl+Z once: exactly one step comes back.
4. Click a wall, then drag it. Expect the preview to follow the mouse smoothly.
5. Select several rooms, Ctrl+C, then Ctrl+Shift+V and move the mouse. Expect the ghost to follow without lag. Esc cancels.

## Automated checks

```
node scripts/make-fixture-50.mjs --check
npx vitest run
npm run e2e:firefox -- e2e/perf.spec.ts
npx playwright test e2e/perf.spec.ts --project=chromium
```

Look for the lines starting `PERF`. In CI the spec only prints numbers.

## Files worth reading, in order

1. `docs/tasks/t_d41e7153/TEST_HANDOFF.md`: test cases and my measured numbers.
2. `scripts/make-fixture-50.mjs`: generates the 50-room project.
3. `src/testing/hook.ts`: the new `__solid.perf()`.
4. `e2e/perf.spec.ts`: the measuring spec.
5. `src/canvas/sceneSync.ts`: the speed fix (needed because the nudge cost was here).
6. `src/canvas/sceneSync.reuse.test.tsx`, `src/testing/perf.test.ts`: unit tests.

## Known limits

- A drag move measures only the plain-box preview update; no model is derived on a move.
- Per your decision "B", orbit and pan have no sandbox gate. The test still prints their median and p95 (50 rooms and a 2-room control) but never fails on them. In my sandbox the 50-room orbit p95 was 70-120 ms in both browsers and the 2-room control 18-67 ms. Software rendering makes this hard to read, so orbit smoothness is judged only on your Mac (steps 1-2 above). When you try it with 50 rooms, orbit, pan and zoom for a while, nudge a room, drag a wall and paste-preview 10 rooms, in Firefox and Chrome.
- The sandbox was shared and Chromium crashed now and then; I used retries.
- Real Chrome (the `chrome` project) ran report-only in CI; the Mac was not tested.
