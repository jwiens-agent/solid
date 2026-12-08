# T3 test handoff: keymap data layer

Branch: `feat/t3-keymap-data`. Only `packages/keymap/` changed (plus this folder).

## Setup
```sh
cd /Users/jwiens/hermes-workspace/repos/solid
git fetch origin && git checkout feat/t3-keymap-data
npm ci
```

## Full suite
```sh
npm test -w @solid/keymap      # expect: 5 files, 32 tests passed
npm run lint                   # expect: no errors, Prettier clean
npm run check:keymap           # expect: "check:keymap OK (no dependencies)"
npm run build -w @solid/keymap # expect: no output, dist/ created
```
Standalone check: copy `packages/keymap/` to a scratch dir under `$HOME`, delete its `tsconfig.json` (it points at the repo root and is only for the editor), run `npm install && npm run build && npm test`. Expect 32 tests passed.

## Test cases (acceptance criteria)
| # | Case | Input | Expected | AC |
|---|------|-------|----------|----|
| 1 | Option letter | `{code:'KeyS',key:'ß',altKey:true}` | `Alt+s` | 1 |
| 2 | Ctrl+Shift | `{code:'KeyZ',key:'Z',ctrlKey,shiftKey}` | `Ctrl+Shift+z` | 1 |
| 3 | Digits | `Digit1`, `Numpad1` | `1` | 1 |
| 4 | Bare modifiers | key `Shift`/`Control`/`Alt`/`Meta` | `null` | 1 |
| 5 | Named keys | ArrowUp+shift, Escape, Space (`key:' '`), F2, PageDown | `Shift+ArrowUp`, `Escape`, `Space`, `F2`, `PageDown` | 1 |
| 6 | classify valid | `Ctrl+Z`, `s r`, `b`, `Delete`, `Shift+ArrowUp`, `F2`, `PageUp` | modifier, combo, combo, single, single, single, single | 2 |
| 7 | classify invalid | `Ctrl+a b`, `a Shift+b`, `Ctrl+,`, `,`, empty, Shift alone | `{error}` (parseSequence throws) | 2 |
| 8 | Round trip | `parseSequence(formatSequence(s))` for each kind | equal; `shift+ctrl+Z` formats `Ctrl+Shift+z`; `meta+alt+ctrl+shift+K` formats `Ctrl+Alt+Shift+Meta+k` | 3 |
| 9 | Table set/reset | set, reset(id), reset() | values change then return to defaults; `overrides()` is `{}` after reset | 4 |
| 10 | Unbind | `set(id, [])` or override `[]` | `forCommand` is `[]`; `overrides()` has `id: []` | 4 |
| 11 | Late default | saved overrides + a new default command | new command gets its default | 4 |
| 12 | Context kept | `set('paste.side.left', ...)` | context stays `pastePreview`; `commandsFor(ArrowLeft,'global')` is only `nudge.left` | 4 |
| 13 | Conflicts | same keys, two commands, same context | one conflict | 5 |
| 14 | Not conflicts | `s` vs `s r`; same command twice; `ArrowLeft` in global vs pastePreview | `[]` | 5 |
| 15 | Independence | `grep -rn "from '" packages/keymap/src` and look for non-relative imports | none | 6 |

## Edge cases to try
- `parseSequence` of `Ctrl+Ctrl+a`, `Foo+a`, `F13`, and the empty string all throw.
- `new BindingTable(defaults, {'edit.undo': ['Ctrl+,']})`: the invalid sequence is ignored, so undo ends up unbound (deliberate: bad stored data must not crash the app).
- A command with no default can be bound by override or `set`; its context is `global`.
- `browserReserved(parseSequence('Ctrl+W'))` is true; `Ctrl+S` and `Alt+N` are false.
