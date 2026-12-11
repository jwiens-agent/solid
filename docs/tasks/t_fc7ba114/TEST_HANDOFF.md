# T27 test handoff — keep gesture overrides stored before T24

Branch `feat/t27-prefs-keep-overrides`. Run everything from the repo root.

## Setup

```
npm ci
npx playwright install firefox chromium
```

Firefox e2e runs headed (xvfb on Linux). If port 4173 is busy on your machine, a local copy of
`playwright.config.ts` with another port works; do not commit it.

## Full suites

```
npm run typecheck
npm run lint
npm test
npm run e2e:firefox -- e2e/prefs.spec.ts
npm run e2e:chromium -- e2e/prefs.spec.ts
```

Expected: all pass, no failures. (Counts are not fixed; any failure is a fail.) Then run the whole
e2e set for both browsers once.

## Unit cases (`src/prefs/schema.test.ts`, `src/prefs/storage.test.ts`)

| Case | Input | Expected | AC |
| --- | --- | --- | --- |
| orbit / pan / zoom on Alt+Left | `gestures: { <g>: ["Alt+Left"] }` | `{ <g>: ["Alt+Left"], drawOnGround: [] }`, exactly one problem: `Preferences: "Alt+Left" is bound to <g>, so "Draw box on the ground" has no chord now. Pick one in Preferences.` | 1 |
| other overrides kept | orbit `Alt+Left`, pan `Alt+Right` | both kept plus `drawOnGround: []` | 1 |
| camera vs camera | orbit and pan both `Alt+Right` | `{}`, one T21 message (`using the default gestures`) | 2 |
| stored drawOnGround conflict | `drawOnGround: ["Shift+Left"]`, `pan: ["Shift+Left"]` | `{}`, T21 message | 2 |
| camera conflict plus default hit | orbit `Alt+Left`, pan and zoom `Alt+Right` | `{}`, T21 message | 2 |
| no conflict | orbit `Alt+Right` | as before, no problem; `orbit Alt+Left` with `drawOnGround: []` gives no problem | 3 |
| round trip | serialize the loaded prefs, parse again | text has `drawOnGround: []`; same prefs, no problem | 4 |
| fake store | `loadPrefs` on the AC1 record | `setItem` never called; only `solid.prefs.v1` read | 5, 7 |

## e2e cases (`e2e/prefs.spec.ts`, both browsers)

1. Seed `solid.prefs.v1` before load with `{format:"solid-prefs",version:1,gestures:{orbit:["Alt+Left"]}}`.
   Expected: status bar message is the AC1 text; the record in `localStorage` still has only `orbit`.
2. Press `o`, then `p`. Expected: orbit chip `Alt+Left×`; "Draw box on the ground" shows
   `nobinding-drawOnGround`, no chips. Escape closes.
3. Press `b`, hold Alt and drag with the left button on the canvas. Expected: the view direction
   from `__solid.camera()` changes (polled up to 10 s, D48), no room is added, no `room.drawBox`
   mouse entry in `__solid.log()`.
4. Run `grid.setSize` (0.5), reload. Expected: no notice, prefs gestures
   `{ orbit: ["Alt+Left"], drawOnGround: [] }`, stored grid size 0.5.
5. Separate test: with `solid.keymap.v1` seeded, loading leaves it unchanged (AC7).

## Mutations to run (AC1, AC2)

- In `src/prefs/schema.ts` make the rescue branch unreachable (`if (false && hit && rescued?.ok)`):
  the AC1 tests, AC4, AC5 and the e2e must fail.
- In `defaultDrawOnGroundConflict` (`src/prefs/gestures.ts`) delete the `hasOwnProperty` line or
  the `finishOverrides({ ...kept, drawOnGround: [] })` line (fallback applied too broadly): the AC2
  tests must fail.

## Edge cases

- A record with explicit `drawOnGround: []` and orbit `Alt+Left` loads silently.
- A bad chord string in a gesture still gets T21's per-gesture message and is dropped before the rescue check.
- Nothing is written to storage on load (check `localStorage` before any change).
