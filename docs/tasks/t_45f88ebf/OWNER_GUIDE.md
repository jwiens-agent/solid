# T4 owner guide: keymap combo matcher and context map

## What changed and why
- New `createMatcher` in `packages/keymap/src/matcher.ts`: the rules for shortcuts and combos (`s r`, Enter, Esc, Backspace, no timeout) as a pure state machine with no DOM. It also respects *active contexts*: only bindings in an active context count, and when two active contexts bind the same keys the earlier one wins (so a paste preview's arrow keys beat the global ones).
- `BindingTable` takes an optional third argument `{ contexts: { commandId: context } }` (rev 3, D34). A command with no default shortcut but in a modal context now keeps that context when the user binds it, after a reload and after an import. A default that disagrees with the map, or an empty/non-string context, throws at construction.
- `apply()`'s order bookkeeping also changed: membership in `order` is tracked with a private set, so mapped commands without defaults get listed, and a reset of a never-bound command leaves it unbound while a later `set` lists it (fix of a review finding). All T3 tests pass unchanged.

## Run it
```
npm ci --ignore-scripts
npm test -w @solid/keymap
```
All tests should pass. It is a library, so there is no screen to look at.

## Manual checks
1. `npm test -w @solid/keymap -- matcher` : all green. Matcher behaviour per rule is in `test/matcher.test.ts`.
2. `npm test -w @solid/keymap -- keymap.contexts` : all green; this is the context map.
3. Optional: `npm run build -w @solid/keymap`, then in `node` import `packages/keymap/dist/index.js`, make `createMatcher(() => [{command:'a',keys:parseSequence('s r')}])` and feed `parseSequence('s')[0]`: you get a `pending` result; feeding `r` gives `run`.

## Files to read, in order
1. `packages/keymap/src/matcher.ts`: the matcher.
2. `packages/keymap/src/keymap.ts`: the constructor validation and context map (small diff).
3. `packages/keymap/src/index.ts`: new exports.
4. `packages/keymap/test/matcher.test.ts`, `test/keymap.contexts.test.ts`.

## Decisions and limits
- `feed(chord, { repeat })`: the adapter (T5) tells the matcher about auto-repeat. Repeats are ignored only while a combo is pending; otherwise a held arrow key keeps running its command. `feed(null)` is a bare modifier and is ignored.
- If one context binds the same keys to two commands (a conflict), the first one wins in the matcher.
- Backspace on a one-key combo ends it (`emptied`), so PLAN AC 6 is tested as `g`, Backspace, then `g`, `s`.
- Not done here (later tasks): DOM adapter, recorder, storage and README docs (T5), app wiring (T8).
