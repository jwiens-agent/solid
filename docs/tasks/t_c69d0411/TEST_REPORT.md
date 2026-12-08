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
