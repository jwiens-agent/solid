# T4 test handoff: keymap combo matcher and context map

Branch `feat/t4-keymap-matcher` (worktree branch `wt/t_45f88ebf`). Only `packages/keymap/` changed.

## Setup
```
cd <worktree>
npm ci --ignore-scripts
```

## Full suite
```
npm test -w @solid/keymap
```
Expected: every file passes, 0 failures. (No count is pinned; the T3 test files must pass unchanged.)
Also: `npm run build -w @solid/keymap`, `npx eslint packages/keymap`, `npx prettier --check packages/keymap`, and `cd packages/keymap && npx tsc -p tsconfig.json --noEmit`; all clean.

Package-only copy (must be under $HOME, not /tmp):
```
D=$HOME/keymap-copy-t4; mkdir $D
cd packages/keymap && cp -r package.json tsconfig.json tsconfig.build.json vitest.config.ts src test README.md $D/
cd $D && npm install && npm run build && npm test
```
Expected: install, build and tests all succeed. `packages/keymap/package.json` has no `dependencies`; `grep -rn "from '\.\./\.\./\|from '\.\./\.\./\.\." packages/keymap/src` returns nothing.

## Test cases (`test/matcher.test.ts`, bindings `Ctrl+z`, `s r`, `s`, `g s`, `b`, `ArrowUp`, `Shift+ArrowUp`, `Escape`, all global)
| AC | Input | Expected |
|---|---|---|
| 1 | `Ctrl+z`; `ArrowUp`; `Shift+ArrowUp` | `run` at once |
| 2 | `b`; `s` then `r` | `run` sel.b; `run` sel.sr on the second key |
| 3 | `s` | `pending`, complete = `s`, candidates `[s, s r]`; Enter runs `s`; `s` then `r` runs `s r` |
| 4 | `g`, Enter | `end: enter-no-match`, nothing runs |
| 5 | `s`,`x`; `q` | `end: no-match` |
| 6 | `g`, Backspace | `end: emptied`; then `g`,`s` runs `g s`. A 3-key case (`a b c`/`a b d`) shows Backspace keeps the earlier keys pending |
| 7 | `g`, Escape; Escape alone | `end: cancelled` without running `Escape`; then `Escape` binding runs |
| 8 | `g` then `ArrowUp`, or `Ctrl+z` | `end: no-match`, nothing runs |
| 9 | repeat, `null` (bare modifier) while pending; `vi.useFakeTimers()` + advance 1 h (a `setTimeout` timeout would fail it) | same pending result, no change |
| 10 | ArrowDown, Escape, Delete, Backspace, Enter, Tab, Space, F1 | never `pending` |
| 11 | change the bindings array between keys | new bindings used |
| 12 | contexts: default, `['preview']`, `['preview','global']`, changed between feeds | as in PLAN AC 12 |
| 13 | `test/keymap.contexts.test.ts` | as in PLAN AC 13 (map, conflicts, overrides, reset, throws, global fallback) |

## Edge cases covered (check they exist and pass)
- `Shift+Enter` / `Ctrl+Escape` while pending are not Enter/Escape (`no-match`).
- A repeat with nothing pending is processed normally (held arrow keeps running).
- Results and `pending()` are copies; mutating them or the fed chord changes nothing.
- Malformed bindings are skipped, not thrown on. A throwing `getBindings` leaves the pending combo as it was.
- `__proto__`/`constructor` command ids; contexts named `constructor`/`toString` are not active unless listed; inherited keys of `opts.contexts` are ignored; the map is copied.
- A default that disagrees with the map throws for any of the command's defaults; the empty string, a number and `null` as a context throw.

## Round 1 fix checks
- `keymap.contexts.test.ts` "reset before the first set" (a), (b), (c): reset of a never-bound command leaves it unbound; a later `set` lists it (no opts and mapped), gives the `Tab` conflict, and a `['preview','global']` matcher runs `preview.extra`; `reset()` then `set` of a new id lists it.
- `matcher.test.ts` "input hygiene": invalid `g Ctrl+s` gives `end: no-match`; bindings with non-array `keys` are skipped and `feed` does not throw. Mutants deleting the classify filter or the `Array.isArray` guard must fail.

## Interpretation note
PLAN AC 6 says "`g`, then Backspace, then `s` runs `g s`". Backspace on a one-key combo ends it (`emptied`), so the test types `g`, Backspace, then `g`, `s`.
