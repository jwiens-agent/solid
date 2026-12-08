# T20 test handoff: keymap mouse gesture bindings

Branch: `feat/t20-keymap-gestures` (PR "T20: keymap mouse gesture bindings"). Package code only, no app code.

## Setup
```
git fetch origin && git checkout feat/t20-keymap-gestures
npm ci
```

## Run
- Package tests: `npm run test:keymap` (all files pass; the new file is `packages/keymap/test/gesture.test.ts`).
- Whole suite: `npm test` (all pass, no failures).
- `npm run typecheck`, `npm run lint` (clean).
- Standalone check: `npm run check:keymap`. Expect `imported @solid/keymap 0.0.0` then `check:keymap OK (no dependencies)`. If the machine's /tmp is full, run it with `TMPDIR` set to another folder.

## Test cases (acceptance criteria from PLAN T20)
1. **Parse/format (AC1).** `parseGestureChord('shift+CTRL+middle')` formats to `Ctrl+Shift+Middle`. All 48 button x modifier chords round-trip in canonical order `Ctrl+Alt+Shift+Meta+Button`, in any letter case. Errors, each with a clear message: `''` (Empty), `'Ctrl'` (no button), `'Wheel'` (Unknown mouse button), `'Left+Middle'` (two buttons), `'Ctrl+Ctrl+Left'` (Duplicate modifier), `'Hyper+Left'` (Unknown modifier).
2. **Events (AC2).** `gestureChordFromEvent({button:1, shiftKey:true})` gives Shift+Middle. Buttons 0/1/2 give left/middle/right with each modifier flag. Buttons 3, 4, -1, 1.5, NaN give `null`.
3. **Table (AC3).** With gestures pan/orbit/zoom, defaults `Middle`, `Shift+Middle`, `Ctrl+Middle`, `isReserved: plainButtons('left','right')`: `gestureFor` finds each default, `null` for `Alt+Middle`. `set('pan',[Alt+Right])` then `overrides()` is `{pan:['Alt+Right']}`. `set('zoom',[])` unbinds. `reset('pan')` and `reset()` restore. Setting back to the default removes the override. A default added after saving overrides still applies.
4. **Reserved (AC3).** `check`/`set` refuse plain Left and plain Right (`reserved`) and an unknown gesture (`unknown-gesture`, also for `toString`, `__proto__`). They accept `Middle`, `Shift+Left`, `Alt+Right`, `Ctrl+Alt+Shift+Meta+Left`. Without `isReserved` nothing is reserved.
5. **Conflicts (AC4).** Two gestures on one chord give one conflict listing both. One gesture bound twice to a chord gives none.
6. **Overrides parser (AC5).** Accepts `{pan:['alt+right'], zoom:[]}` (canonical output). Rejects null, array, string, number, unknown gesture, non-array value, non-string chord, invalid chord.
7. **Standalone and deps (AC6).** `check:keymap` passes. `packages/keymap/package.json` has no `dependencies`. `grep -rn "from '\.\./\.\./\|from '\.\./\.\./\.\." packages/keymap/src` shows nothing outside the package. Existing keyboard tests unchanged.

## Edge cases / failure paths
- A failed `set` (one reserved chord in the list) leaves the previous chords unchanged.
- Constructor rejects: reserved default, default for unknown gesture, unknown or reserved override, duplicate or empty gesture id.
- Mutating arrays/objects passed in, or returned by `forGesture`, `all`, `overrides`, `findGestureConflicts`, never changes the table.
- Inherited names (`toString`, `__proto__`, `constructor`) are unknown gestures.
- Mutation check done by the developer: removing the reserved check, the unknown-gesture check, the duplicate-modifier check, output copying, or the "drop override equal to default" rule each makes at least one test fail.
