# T27 — Keep gesture overrides stored before T24

## What changed and why

Before T24, you could have set a camera gesture (orbit, pan or zoom) to `Alt+Left`. T24 made
`Alt+Left` the default for "Draw box on the ground", so loading such saved preferences found a
conflict and threw away **all** your mouse gesture settings. Now (your decision Q19 = a, D46) the
load keeps your overrides, leaves "Draw box on the ground" without a chord, and shows one message in
the status bar. Any other conflict behaves as before. Loading writes nothing; the next preference
change saves the record with the empty ground binding, so the message stops. Storage key and
version are unchanged.

## Run it

```
npm ci
npm run build && npx vite preview
```

Open the printed address.

## Manual checks

1. In the browser console on the app page, run
   `localStorage.setItem('solid.prefs.v1', JSON.stringify({format:'solid-prefs',version:1,gestures:{orbit:['Alt+Left']}}))`
   and reload. Expect the status bar to say `Preferences: "Alt+Left" is bound to orbit, so "Draw box on the ground" has no chord now. Pick one in Preferences.`
2. Press `o` then `p`. Expect orbit with `Alt+Left` and "Draw box on the ground" showing "no mouse binding". Record a chord there if you like, then Save.
3. Hold Alt and drag with the left button on the canvas. Expect the view to orbit; no box starts.
4. Change the grid size or toggle snap, then reload. Expect no message and orbit still on `Alt+Left`.
5. Set pan and orbit to the same chord in the console record and reload. Expect the old behaviour: all gesture settings back to defaults, one message.

## Files to read, in order

1. `src/prefs/schema.ts` — `parseGestures` tries the rescue before falling back.
2. `src/prefs/gestures.ts` — `defaultDrawOnGroundConflict`, the check that the only conflict is with the default ground chord.
3. `src/prefs/schema.test.ts`, `src/prefs/storage.test.ts` — unit tests for AC1–AC5, AC7.
4. `e2e/prefs.spec.ts` — the real-browser test (Firefox and Chromium).
5. `README.md` — one sentence about the rule.

## Known limits

- The Preferences dialog already showed an unbound ground row and lets you record a chord, so it needed no change.
- Not tested: a stored record that also holds extra unknown gesture names beyond the unit cases; Safari.
