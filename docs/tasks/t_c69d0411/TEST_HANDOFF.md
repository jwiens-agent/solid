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
npm test -w @solid/keymap      # expect: all test files and tests pass, none fail
npm run lint                   # expect: no errors, Prettier clean
npm run check:keymap           # expect: "check:keymap OK (no dependencies)"
npm run build -w @solid/keymap # expect: no output, dist/ created
```
Standalone check: copy `packages/keymap/` to a scratch dir under `$HOME`, delete its `tsconfig.json` (it points at the repo root and is only for the editor), run `npm install && npm run build && npm test`. Expect all tests to pass.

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

## Round 1 fixes (architect CHANGES) — new tests in `packages/keymap/test/round1.test.ts`
Run `npm test -w @solid/keymap`; every test must pass (no pinned count). Cases covered:
1. Numpad: `{code:'Numpad1', key:'1'}` → `1`; `{code:'Numpad1', key:'End'}` → `End`; Numpad2/ArrowDown, Numpad7/Home, Numpad9/PageUp, Numpad0/Insert give the named key; Numpad5/`Clear` → `5`; Digit1 → `1`.
2. `browserReserved`: Ctrl+Shift+R, Ctrl+R, F5, Ctrl+F5, Meta+Shift+W/T/N are all reserved (RESERVED is built through formatSequence(parseSequence())); Ctrl+Z and F6 are not.
3. `set` with an invalid sequence throws an Error containing the sequence and the reason (`Unsupported key`, `Empty sequence`, `multi-key`), and the table (`all()`, `overrides()`) stays unchanged. `set(id, [])` unbinds. `new BindingTable(defaults, t.overrides())` reproduces `all()` and `forCommand`.
4. Mutating the array passed to `set`, or the result of `all()`, does not change `overrides()` or `forCommand`.
5. `set('__proto__', …)`: `overrides()` has own property `__proto__`, plain prototype, and round-trips through the constructor.
Manual check: `grep -rn "32" docs/tasks/t_c69d0411/OWNER_GUIDE.md docs/tasks/t_c69d0411/TEST_HANDOFF.md` shows no test count.

## Round 2 fixes (architect CHANGES) — new tests in `packages/keymap/test/round2.test.ts`
Run `npm test -w @solid/keymap`; every test must pass (no pinned count; last local run: 9 files, 145 tests).
1. `set` copies each chord by reading `key/ctrl/alt/shift/meta` (helper `copyChord`), classifies and stores that copy; `all()` and `forCommand` use the same helper. Test: a class with prototype getters for the five fields → after `set`, `overrides()` is `{'edit.undo': ['Ctrl+x']}` and `new BindingTable(defaults, t.overrides()).forCommand(id)` is `Ctrl+x`.
2. `RESERVED_RAW` and `RESERVED` are exported from `src/conflicts.ts` only. Check: `grep -n RESERVED packages/keymap/src/index.ts` prints nothing. Test loops over all entries: each `RESERVED` entry equals `formatSequence(parseSequence(entry))`; `browserReserved(parseSequence(raw))` is true for each `RESERVED_RAW`. The old eight-lookup test is renamed "eight canonical lookups (regression)" in round1.test.ts.
3. Modifier lookup uses a `Map`: `constructor+a`, `__proto__+a`, `toString+a` throw "Unknown modifier"; the `BindingTable` constructor ignores such a stored override like other invalid text (`['constructor+a','Ctrl+y','nonsense+']` → only `Ctrl+y` kept).
4. `tester.round1.test.ts` "error names the command or sequence and a reason" now builds the invalid sequence from valid chords and asserts the message contains `Ctrl+a b` and more text (the reason).
Also: JSDoc on `all()` says the order of commands without defaults is unspecified. The BindingTable constructor is unchanged.
