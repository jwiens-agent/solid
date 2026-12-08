# T3 owner guide: keymap data layer

## What changed and why
`packages/keymap` now has the data layer of the shortcut system: turning a key event into a "chord", reading and writing shortcut text like `Ctrl+Shift+z` or `s r`, a table of bindings with your overrides on top of the defaults, contexts (so the same key can mean different things in the paste preview), and conflict detection. It needs no browser and no other part of solid, so it can be reused elsewhere. The matcher that actually runs shortcuts comes in T4.

## How to run it
```sh
cd /Users/jwiens/hermes-workspace/repos/solid
git checkout feat/t3-keymap-data
npm ci
npm test -w @solid/keymap
```

## Manual checks
1. `npm test -w @solid/keymap`: expect all tests to pass (no failures).
2. `npm run check:keymap`: expect "OK (no dependencies)".
3. `npm run lint`: expect no errors.
4. Read `packages/keymap/README.md` and confirm the examples match what you expect the shortcuts to look like.

## Files to read, in order
1. `packages/keymap/src/chord.ts`: chord type, event conversion (letters from `code`, D6), parse/format of one chord.
2. `packages/keymap/src/sequence.ts`: parse/format/classify of whole shortcuts.
3. `packages/keymap/src/keymap.ts`: `BindingTable` (defaults + overrides).
4. `packages/keymap/src/conflicts.ts`: `findConflicts` and `browserReserved`.
5. `packages/keymap/test/*.test.ts`: one file per module, mapped to acceptance criteria.
6. `packages/keymap/README.md`: usage.

## Known limits
- No matcher, DOM adapter, recorder or storage yet (T4, T5).
- `parseSequence` accepts a few aliases (`Cmd`, `Option`, `Esc`, `Del`, `Return`) and always formats the canonical name.
- Invalid sequences inside saved overrides are silently ignored.
- The reserved list is a fixed set of Chrome/Firefox shortcuts; it is not tested in real browsers.
- Not tested: use in the app (nothing imports the new API yet).

## Round 1 review fixes
- NumLock-off numpad keys now give their named key (End, Home, …); NumLock-on gives the digit.
- Browser-reserved list gained Ctrl+Shift+R, Ctrl+R, F5, Ctrl+F5 and the Meta+Shift+* entries now match (list is built in canonical form).
- `BindingTable.set` rejects invalid sequences with a clear error and changes nothing; it and `all()` copy chords so callers can't alter the table; `overrides()` handles an id like `__proto__`.
- Tests: `npm test -w @solid/keymap`, all should pass. New tests are in `packages/keymap/test/round1.test.ts`.

## Round 2
Hardening only, no behaviour change for valid input: chords are copied field by field in `set`, `all()` and `forCommand`; modifier names such as `constructor` are rejected as unknown; reserved-chord lists are exported from `conflicts.ts` (not the package index) so a test can check every entry. Run `npm test -w @solid/keymap`.
