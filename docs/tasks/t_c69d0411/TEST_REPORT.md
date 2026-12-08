# T3 test report

Branch `feat/t3-keymap-data`, developer commit 1e05440. Tests added: `packages/keymap/test/tester.t3.test.ts` (48 cases, independent of the developer's tests). No application code changed.

## Cases (all PASS)
| AC | Cases |
|----|-------|
| 1 chordFromEvent | Option+S -> `Alt+s`; Ctrl+Shift+Z -> `Ctrl+Shift+z`; Digit1/Numpad1 -> `1`; bare Shift/Control/Alt/Meta -> null; named keys (Shift+ArrowUp, Space, F2, Escape); punctuation -> null |
| 2 classify | 9 valid examples by kind; 10 rejected texts (`Ctrl+a b`, `a Shift+b`, `Ctrl+,`, `,`, empty, `Shift`, `Ctrl+Ctrl+a`, `F13`, `Foo+a`, `a Delete`); classify([]) and Shift-alone chord object give an error |
| 3 round trip | 8 sequences round-trip and format canonically; case-insensitive parse; `Ctrl+Alt+Shift+Meta+k` order |
| 4 BindingTable | set / reset(one) / reset(); overrides hold only differences (same-as-default is not an override); `[]` unbinds and survives save and reload; default added after saved overrides applies; set keeps context; commandsFor filters by context; unknown command lands in global; forCommand returns copies |
| 5 conflicts | same keys in same context (global and non-global); prefix, same command twice, and different contexts are not conflicts; browserReserved true/false cases |
| 6 independence | no non-relative import in `packages/keymap/src` (grep); `check:keymap` OK; standalone copy passes |

## Commands and results
- `npm test -w @solid/keymap`: 6 files, 80 tests passed (32 developer + 48 mine).
- Full `npm test`: 10 files, 120 tests passed.
- `npm run lint`: clean. `npm run typecheck`: clean. `npm run build -w @solid/keymap`: clean.
- `npm run check:keymap`: "check:keymap OK (no dependencies)".
- Standalone: copied package (minus node_modules, dist, tsconfig.json) to a scratch dir under $HOME, `npm install && npm run build && npm test`: 6 files, 80 tests passed. No `dependencies` in package.json.

## Uncovered criteria
None.

## Handoff notes
Handoff was clear and accurate. Not tested: browserReserved list against real browsers (the developer says the same).

---

# Round 1 (architect CHANGES) — developer commit 238f74f

Tests added: `packages/keymap/test/tester.round1.test.ts` (46 cases, independent of the developer's `round1.test.ts`). No application code changed. The counts above describe the first round; this round is not pinned to a count.

## Cases (all PASS)
| Item | Cases |
|------|-------|
| 1 numpad | Numpad1/End→`End`, 2/ArrowDown, 4/ArrowLeft, 6/ArrowRight, 7/Home, 8/ArrowUp, 9/PageUp, 3/PageDown, 0/Insert give the named key; Numpad0–9 with `key` = digit → digit; Numpad5/Clear → `5`; Digit1 (also with key `End`) → `1`; Shift+End keeps the modifier |
| 2 reserved | Ctrl+Shift+R, Ctrl+R, F5, Ctrl+F5, Meta+Shift+W/T/N, Ctrl+W reserved; Ctrl+Z, F6, Shift+F5, Ctrl+S, Alt+N not; synthetic event inputs for Meta+Shift+W and Ctrl+Shift+R are reserved |
| 3 set | invalid sequences (empty, bare Shift chord, modifier + multi-key) throw and leave `all()`/`overrides()` unchanged, even when a valid sequence precedes the bad one; message names the sequence plus a reason; `set(id, [])` unbinds; `new BindingTable(defaults, t.overrides())` reproduces `all()` and `forCommand` |
| 4 copies | mutating the `set` input (chord fields and array) and the `all()` output leaves `overrides()` and the table unchanged |
| 5 `__proto__` | own property, plain `Object.prototype`, round trip through JSON and the constructor |
| 6 docs | `grep` for a pinned test count in OWNER_GUIDE.md and TEST_HANDOFF.md finds none; PR #8 body has none ("all tests pass") |

## Commands and results
- `npm test -w @solid/keymap`: 8 files, 139 tests passed.
- `npm test` (all workspaces): 12 files, 179 tests passed.
- `npm run lint`: clean. `npm run typecheck`: clean. `npm run build -w @solid/keymap`: clean. `npm run check:keymap`: OK (no dependencies).
- Diff of 1cb9e32..238f74f touches only `packages/keymap/` and `docs/tasks/`.

## Uncovered criteria
None. The context-for-commands-without-defaults question was deliberately not addressed (per the card).

## Handoff notes
Handoff was accurate. Only note: canonical-form of RESERVED is checked indirectly (Meta+Shift+* entries now match synthetic event inputs); the RESERVED set is not exported, so it cannot be enumerated directly.

# Round 2 (architect CHANGES) — developer commit d227915

Tests added: `packages/keymap/test/tester.round2.test.ts` (independent of the developer's `round2.test.ts`). No application code changed.

## Cases (all PASS)
| Item | Cases |
|------|-------|
| 1 copyChord | prototype-getter class: after `set`, `overrides()` is `["Ctrl+x"]` and `new BindingTable(defaults, overrides()).forCommand` gives `Ctrl+x`; two-chord getter sequence (`k c`) is stored and returned as plain objects (own keys key/ctrl/alt/shift/meta, `Object.prototype`) from `forCommand` and `all()`; extra fields on a chord are not stored; invalid getter-class sequence throws a message naming `Ctrl+a b` and leaves the table unchanged |
| 2 reserved | every `RESERVED` entry equals `formatSequence(parseSequence(entry))`; every `RESERVED_RAW` entry is `browserReserved` and its canonical form is in `RESERVED`; `src/index.ts` exports neither name (`'RESERVED' in api` is false) while `browserReserved` is still exported |
| 3 own aliases | `constructor+a`, `__proto__+a`, `toString+a`, `hasOwnProperty+a`, `valueOf+a` throw "Unknown modifier" from `parseChord` and `parseSequence`; real aliases (CONTROL, Option, cmd, super, win) still parse; the constructor ignores such stored overrides and keeps valid ones (and other commands) |
| 4 error text | `set` of `[...parseSequence('Ctrl+a'), ...parseSequence('b')]` throws a message containing `Ctrl+a b`, the command id and a reason; table unchanged |
| Optional | `all()` JSDoc present (read in the diff); round 1 files carry "synthetic event inputs" at the two report lines |

## Commands and results
- `npm test -w @solid/keymap`: 10 files, 159 tests passed.
- `npm test` (all workspaces): 14 files, 199 tests passed.
- `npm run lint`: clean. `npm run typecheck`: clean. `npm run build -w @solid/keymap`: clean. `npm run check:keymap`: OK (no dependencies).
- `grep -n RESERVED packages/keymap/src/index.ts`: no output. The BindingTable constructor is untouched in the diff 9aaf515..d227915.
- Diff 9aaf515..d227915 touches only `packages/keymap/` and `docs/tasks/`.

## Uncovered criteria
None.

## Handoff notes
Handoff was accurate. Two of my first drafts of tests failed because of my own mistakes (a multi-key sequence cannot contain a modifier), not the code; they were fixed in the tests.
