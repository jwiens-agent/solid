# T20 owner guide: keymap mouse gesture bindings

## What changed and why
`packages/keymap` can now describe mouse gestures such as "Shift + middle-drag". This is the model behind R4.4: pan, orbit and zoom are user preferences, not shortcuts. Any mix of Ctrl, Alt, Shift and Meta plus a left, middle or right drag is a valid chord. Which chords are off limits (plain left, plain right) is not built in. The app passes that rule in later. The package still has no dependencies. No app code changed.

## How to run
```
npm ci
npm run test:keymap     # package tests, including the new gesture tests
npm run check:keymap    # builds, packs and installs the package in a clean folder, then imports it
```

## Manual checks
1. `npm run test:keymap` shows all tests passing. Expect: no failures.
2. `npm run check:keymap` ends with `check:keymap OK (no dependencies)`.
3. Open `packages/keymap/package.json`: there is no `dependencies` entry.
4. In the test file, find "round-trips all 48 chords": every button and modifier mix converts to text and back.
5. Find "check and set refuse reserved chords": plain Left and Right are refused, `Shift+Left` is accepted.

## Files to read, in order
1. `packages/keymap/src/gesture.ts`: the whole feature (chord parse/format, event conversion, `GestureTable`, conflicts, overrides parser).
2. `packages/keymap/src/index.ts`: the new exports.
3. `packages/keymap/test/gesture.test.ts`: the tests.
4. `scripts/check-keymap-standalone.mjs`: the standalone check now also parses `Shift+Middle`.

## Known limits
- No README section yet; T5 writes the package docs.
- Several chords on one gesture are allowed. If two gestures share a chord, the earlier gesture wins and `findGestureConflicts` reports it. The app decides how to show that.
- Not tested in a browser: there is no UI in this task.
- The modifier alias list is copied from the keyboard module (it is not exported there, and that file is out of scope here).
