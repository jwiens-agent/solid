# T24 — Draw box on the ground: test handoff

Branch `feat/t24-draw-on-ground` (off main 1445a14). All commands run from
`/Users/jwiens/hermes-workspace/repos/solid`.

## Setup
```
git fetch origin && git checkout feat/t24-draw-on-ground
npm ci
export TMPDIR=$HOME/tmp && mkdir -p $TMPDIR
```

## Full suites (every test passes, none skipped)
```
npx tsc --noEmit
npm run lint
npm test
npm run e2e:chromium
npm run e2e:firefox
```
`npm run e2e:firefox` is headed and wraps itself in xvfb-run on Linux. The e2e config uses
port 4173 with `reuseExistingServer: false`. If something else holds that port ("Port 4173 is
already in use"), stop it, or run with a throw-away copy of the config on another port (never
commit it).

## Test cases
| # | AC | What | Input | Expected | Where |
|---|----|------|-------|----------|-------|
| 1 | AC1 | Defaults | `gestureTable(defaultPrefs())` | `drawOnGround` = `['Alt+Left']`; `GESTURES` = pan, orbit, zoom, drawOnGround | `src/prefs/gestures.test.ts` |
| 2 | AC1 | Refusals | `prefs.setGestures {gesture:'drawOnGround', chords:[X]}` for `Alt+Middle`, `Alt+Right`, `Left` | `ran:false`, `bad-args`, text "Draw box on the ground needs the left button and a modifier." | `gestures.test.ts`, `src/features/prefs/commands.test.ts` |
| 3 | AC1 | Accept | `Ctrl+Shift+Left` | accepted and stored in `prefs.gestures.drawOnGround` | same |
| 4 | AC1 | Conflict | `Alt+Left` also bound to pan | refused, naming both; the Preferences draft shows the conflict on both rows and Save is blocked | `gestures.test.ts`, `src/ui/prefs/draft.test.ts` |
| 5 | AC1 | `cameraGestureFor` | Alt+Left with defaults and after a rebinding | `null` for drawOnGround chords; pan/orbit/zoom for theirs | `gestures.test.ts` |
| 6 | AC1 | Capture refuses | `chordFromPress(plain left, 'drawOnGround')` | `ok:false` with the message above | `src/ui/prefs/draft.test.ts`, e2e AC5 |
| 7 | AC2 | Roof rule kept | `pickTopElevation`: roof centre, roof edge, wall in front, no modifier | 3 m, 3 m, ground | `src/canvas/tools/drawBox.test.ts` |
| 8 | AC2 | Modifier | same three rays with `onGround = true`; first press with `altKey` | all 0; first corner is the ground point | `drawBox.test.ts` |
| 9 | AC2 | Edges | rebound to Ctrl+Shift: Alt stacks and Ctrl+Shift grounds; no chord bound: Alt stacks; Shift stacks; modifier changes after the first press | as stated | `drawBox.test.ts` |
| 10 | AC3 | e2e | draw A (3 m); plain first press at `screenPoint(A,'top')`, then the same with Alt | plain: base = A's top; Alt: base 0, first corner = ground point under the cursor; each is one `room.drawBox` and one undo | `e2e/draw-ground.spec.ts` |
| 11 | AC4 | e2e | Alt press-and-drag; Alt with two clicks | ground footprint drawn, `camera()` unchanged | same |
| 12 | AC5 | e2e | Preferences: capture Ctrl+Shift+Left, remove Alt+Left, Save, reload | stored `{drawOnGround:['Ctrl+Shift+Left']}`; Ctrl+Shift first press = ground, Alt first press = stack | same |
| 13 | AC6 | e2e (K17) | Alt press then finish, Ctrl+Z; Alt press, Esc, Ctrl+Z | Ctrl+Z reaches the app both times | same |

## Manual checks (optional)
1. `npm run build && npx vite preview`, press `b`, draw a box, then Alt+click on its roof: the new box sits on the ground.
2. Open Preferences (`o`, then `p`): a "Draw box on the ground" row with its hint, chip `Alt+Left`, a capture area, no layout jump when a chip is added to Zoom.

## Edge cases / failure paths
- Plain left in that row's capture area: refusal text, no chip. Alt+Middle or Alt+Right: same.
- Alt+Left added to Pan too: conflict text on both rows; Save does nothing.
- Removing the chip and saving: every first press follows the roof rule.
- Alt+Left must never start a camera gesture.
- Alt+Left was checked in both browsers under the e2e harness (Firefox 159 headed under xvfb, Chromium 159) and is not stolen. macOS itself was not testable in the sandbox.
- Existing unit tests that used `Alt+Left` as a pan example now use `Alt+Shift+Left`.
