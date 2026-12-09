# T21 test handoff: preferences store, grid and units commands

Branch `feat/t21-prefs` (worktree branch `wt/t_48e8cf5d`). Plan: `docs/PLAN.md` T21, §3.9, §3.11, D14, D24.

## Setup (exactly as typed)

```
cd <your worktree of this branch>
npm ci
```

If `/tmp` is full (ENOSPC), run `export TMPDIR=$HOME/tmp && mkdir -p $TMPDIR` first.

## Full suite

```
npx tsc -b && npx eslint . && npx prettier --check . && npx vitest run
```

Expected: every step exits 0 and vitest reports no failed tests. Do not compare with a fixed count; compare with `main`: the new tests only add to it.

e2e (the build runs by itself):

```
npm run e2e:firefox -- e2e/prefs.spec.ts
npm run e2e:chrome -- e2e/prefs.spec.ts      # needs Google Chrome installed
npm run e2e:chromium -- e2e/prefs.spec.ts    # stand-in if Chrome is missing
```

The developer ran Firefox and Chromium (all pass). Real Chrome is not installed in the developer sandbox, so it was not run there.

## Test cases

Unit tests are in `src/prefs/*.test.ts` and `src/features/prefs/commands.test.ts`.

| # | What | Input | Expected | AC |
| --- | --- | --- | --- | --- |
| 1 | Round trip | `serializePrefs` then `parsePrefs` of `{SI, 0.5, snap false, gestures {orbit:[Alt+Right], pan:[Ctrl+Shift+Left]}}` | Equal prefs, no problems | 1 |
| 2 | Missing field | stored text with only `units: "SI"` | other fields default, no problem | 1 |
| 3 | Invalid field | gridSize `0`, `-1`, `"0.5"`, `null`; units `"furlongs"`; snap `"yes"` | that field is the default, one message, other fields kept | 1 |
| 4 | Invalid gestures | reserved `Left`/`Right`, bad chord text, unknown gesture, `gestures` not an object, two gestures on one chord, a `__proto__` key | defaults for those, message(s), never an exception | 1 |
| 5 | Whole file bad | bad JSON, `[]`, `null`, wrong or missing `format`, `version` 2, 0, `"1"` or missing | all defaults, exactly one message | 1 |
| 6 | Toggle and set | run `units.toggle`, `units.setSI`, `grid.setSize {size: 0.5}`, `grid.toggleSnap` | `project.settings` and `prefs` change together; `history.canUndo()` stays false | 2 |
| 7 | Grid refusals | `grid.setSize` with `0`, `-1`, `NaN`, `Infinity`, `"0.5"`, no `size`, an inherited `size` | `{ran:false, reason:'bad-args'}` with a message; state object unchanged | 2 |
| 8 | Grid without args | `grid.setSize` with no arguments | `ui.openDialog('prefs')` and `ui.focusField('gridSize')`, settings unchanged | 2 |
| 9 | Gesture refusals | `prefs.setGestures {gesture:'orbit', chords:['Left']}` and `['Right']` | `bad-args`, message contains `R4.4` | 3 |
| 10 | Gesture conflict | `{gesture:'orbit', chords:['Middle']}` (pan's default) | `bad-args`, message names `pan` | 3 |
| 11 | Gesture accepts | `Alt+Right`, `Ctrl+Shift+Left`; `Middle` for orbit after pan moved to `Alt+Left` | ran true; `prefs.gestures` updated; `project` object identical | 3 |
| 12 | Reset | `prefs.resetGestures` (and with `{gesture}`) | defaults back (`gestures` is `{}`), `project` untouched | 3 |
| 13 | Startup | stored `{SI, 0.5, snap false}` → `initialStateFromPrefs`; nothing stored | settings equal them; defaults are IP, 0.3048, snap on | 4 |
| 14 | Storage failure | `getItem` or `setItem` throws, no storage | no exception; defaults; one message; a failed save is reported once | 1, 6 |
| 15 | e2e save and reload | `__solid.run('units.toggle')`, `__solid.run('grid.toggleSnap')`, reload | settings `SI`, snap off; `localStorage['solid.prefs.v1']` holds them | 5 |
| 16 | e2e keymap store | write `solid.keymap.v1 = 'KEYMAP-VALUE'`, change prefs, reload; then remove the keymap key and reload | keymap value untouched; prefs unchanged by removing it | 5 |
| 17 | e2e corrupt | `page.addInitScript` sets `solid.prefs.v1` to bad JSON / wrong format / version 2 | app starts with defaults; `window.__solidNotices` has exactly 1 entry | 6 |

| 18 | Default list restores default | orbit → `['Alt+Right']`, then orbit → `['Shift+Middle']` | `prefs.gestures` is `{}` (no orbit key); effective orbit is `Shift+Middle`. With `chords:[]` it stays `{orbit:[]}` (unbound) | 3 |
| 19 | Reset must not conflict | pan → `Alt+Left`, orbit → `Middle`, then `prefs.resetGestures {gesture:'pan'}` | `bad-args` naming orbit and saying rebind or reset all; state and storage untouched; reset all still works | 3 |
| 20 | Mixed apply, one write | `prefs.apply {units:'SI', gridSize:0.5, snap:false, gestures:{orbit:['Alt+Right']}}` | exactly one store notification and one `setItem` holding the final record; a rejected apply gives none | 2, 3 |

Automated: `src/features/prefs/round1.test.ts`.

## Edge cases to try by hand

- In the console: `__solid.run('prefs.apply', {units:'SI', gridSize:-1})` → `{ran:false, reason:'bad-args'}` and nothing changes (not even units).
- `__solid.run('prefs.apply', JSON.parse('{"gestures":{"__proto__":["Alt+Right"]}}'))` → bad-args.
- `__solid.run('prefs.setGestures', {gesture:'pan', chords:[]})` → ran true (unbound gesture is allowed).
- Block storage (e2e test "a localStorage that throws"): the app still runs; 2 notices after the first change, still 2 after the second.

## Mutation checks the developer did

With the reserved-chord check, the grid-size check or the "save only when changed" check removed, the tests above fail (14 failures). Please repeat one if you like.

Fix round 1: with each of the three fixes reverted, the matching tests in `round1.test.ts` fail (checked).

## Not covered

Keyboard shortcuts (`u t`, `g s`, `o p`) need T8. There is no dialog UI (T10).
