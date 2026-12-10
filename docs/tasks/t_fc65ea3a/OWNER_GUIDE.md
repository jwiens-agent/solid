# T24 — Draw box on the ground: owner guide

## What changed and why
You decided (Q17 = C) that a first click on a roof edge still stacks a new room, and that a held
key lets you start on the ground instead. This adds that key. By default it is **Alt**; on a Mac
it is **Option+click**. It is a new entry in Preferences, "Draw box on the ground", beside pan,
orbit and zoom, and you can change it the same way. Only the first press matters: pressing or
releasing the key later does nothing. A press bound to Draw box on the ground goes to the tool, never to the camera.

## Run it on the Mac (from /Users/jwiens/hermes-workspace/repos/solid)
```
git checkout feat/t24-draw-on-ground && npm ci && npm run build && npx vite preview
```
Open the address it prints.

## Manual checks
1. Press `b`, click twice, type `3`, Enter. Expected: a room.
2. Press `b`, click at the room's roof centre, click again nearby, Enter. Expected: a new room on top of the first.
3. Press `b`, **Option+click** at the same roof centre (hold Option for the first click only), click nearby, Enter. Expected: a new room on the ground, not on the roof.
4. Press `b`, Option+press on the roof and drag. Expected: a ground footprint, and the view does not move.
5. `Ctrl+Z` after each (on every platform, including the Mac). Expected: it undoes that box.
6. Open Preferences (`o`, then `p`). Expected: row "Draw box on the ground" with chip `Alt+Left`. Click in its box with Cmd+Shift held (`Shift+Meta+Left`; on a Mac Ctrl+click is a right click, so do not use Ctrl), remove `Alt+Left`, Save, reload. Expected: Cmd+Shift+click grounds the box and Option+click stacks again.
7. Click in that row's box with a plain click. Expected: a refusal message, no chip.
8. Add `Alt+Left` to Pan as well. Expected: a conflict on both rows and Save blocked.

## Files worth reading, in order
1. `src/prefs/gestures.ts` — the new `drawOnGround` entry, its chord rule and `cameraGestureFor`.
2. `src/canvas/tools/drawBox.ts` — the first press reads the modifier; base 0 when held.
3. `src/canvas/Viewport.tsx` — one line: the camera asks `cameraGestureFor`.
4. `src/ui/prefs/GestureRow.tsx`, `draft.ts`, `Preferences.module.css`, `src/ui/PreferencesDialog.tsx` — the Preferences row.
5. `src/features/prefs/commands.ts` — the description of `prefs.setGestures`.
6. `e2e/draw-ground.spec.ts` — real-mouse tests for AC3–AC6.

## Known limits
- If stored preferences from before T24 bind `Alt+Left` to pan, orbit or zoom, the app shows a notice once at startup. The notice reads "\"Alt+Left\" is already bound to orbit and drawOnGround … using the default gestures" (orbit in this example), and **all** mouse-gesture overrides go back to the defaults, so rebind them in Preferences.
- Option+click was not tried by hand on a Mac (the sandbox ran Linux). Alt worked in Chromium and Firefox under the e2e harness; please try it on your Mac.
- If an OS or browser takes the Alt key, change the binding in Preferences (K17).
- The Shortcuts screen note still reads "Pan, orbit and zoom are mouse gestures" (not in this task's files).
