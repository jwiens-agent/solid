# T4 TEST_REPORT (tester, round 1)

PR: https://github.com/jwiens-agent/solid/pull/12. Developer commit e3c3add. I added only `packages/keymap/test/tester.t4.test.ts` and this report; no application code changed.

## Cases (all PASS) in `test/tester.t4.test.ts`
- PLAN AC 1-11: immediate shortcuts, unique complete `b`, `s`/`s r` pending with complete+candidates, Enter runs `s`, `g`+Enter `enter-no-match`, `s x` and `q` `no-match`, Backspace `emptied` then `g s` runs, 3-key Backspace keeps earlier keys, Escape `cancelled` without running Escape then Escape binding runs, `g`+ArrowUp / Ctrl+z / Shift+Enter / Ctrl+Escape `no-match`, repeat/null/1h clock unchanged, repeat with nothing pending processed, named keys never pending, bindings re-read on each feed.
- Edge cases: throwing getBindings keeps pending state; results/fed chord are copies; malformed bindings skipped; `__proto__`/`constructor` command ids.
- AC 12: default global, `['preview']`, `['preview','global']`, change between feeds, inherited names (`constructor`, `toString`) inactive.
- AC 13: no-default command keeps `preview`, no false conflict, matcher runs both; same-key Tab conflict; overrides and rebuild from `overrides()`; reset/reset-all keep context; mismatch throws naming command and both contexts; empty string, number and null throw; unmapped command is global; map copied; inherited keys of `opts.contexts` ignored.

## Commands
- `npx vitest run --root packages/keymap test/tester.t4.test.ts`: 25 passed.
- `npm test -w @solid/keymap` (full): 13 files, all passed, 0 failures (developer's 12 files plus mine).
- `npm run build -w @solid/keymap`, `npx eslint packages/keymap`, `npx prettier --check packages/keymap`, `tsc --noEmit`: clean.
- No `dependencies` in package.json; no imports from outside the package.
- Package-only copy under $HOME: npm install, build, test all passed.

## Uncovered criteria
None.

## Handoff notes
Handoff was accurate. AC 6 wording ("g, Backspace, s runs g s") is interpreted as g, Backspace (emptied), then g, s; reasonable, since Backspace on a one-key combo ends it. Handoff says "No count pinned"; fine.

---

# Round 1 (fix of the architect's six required changes), tested at developer head 68cd79d

Tests added: `packages/keymap/test/t4.round1.tester.test.ts` (7 cases). No application code changed.

## Commands and results (local)
- `npm ci --ignore-scripts`: ok.
- `npm test -w @solid/keymap`: before my file 13 files / 242 tests pass; with my file 14 files / 249 tests pass, 0 failures.
- `npm run build -w @solid/keymap`, `npx eslint packages/keymap`, `npx prettier --check packages/keymap`, `tsc -p tsconfig.json --noEmit`: all clean.
- Package-only copy under $HOME (install, build, test): ok, 14 files / 249 tests. `grep "from '../../" packages/keymap/src`: nothing.

## Required changes
| # | Change | Result |
|---|---|---|
| 1a | no opts: reset('x') then set('x') lists x in global; commandsFor, overrides agree; set twice lists once | PASS (dev tests + mine) |
| 1b | map: Tab conflict in preview; ArrowLeft makes [preview, global] matcher run preview.extra; global-only matcher gives none | PASS |
| 1c | reset() then set of new ids lists them once, mapped context kept | PASS |
| 2 | AC 9 uses vi.useFakeTimers + advanceTimersByTime(3_600_000) in matcher.test.ts and tester.t4.test.ts, afterEach restores real timers | PASS |
| 3 | invalid `g Ctrl+s` next to valid bindings: `end: no-match` | PASS |
| 4 | non-array keys (missing, string, null, number, object) skipped, valid run, no throw | PASS |
| 5 | keymap.ts class doc says opts.contexts, else defaults, else global | PASS (read) |
| 6 | OWNER_GUIDE.md and PR body describe the apply() order change | PASS (read; PR body line 6 matches) |

## Deletion checks (each reverted afterwards; worktree clean)
| Mutant | Failing tests |
|---|---|
| remove `Array.isArray(b.keys)` guard | matcher.test.ts "a binding whose keys is not an array..." (1 failure) |
| remove classify filter | matcher.test.ts "an invalid combo binding is skipped..." (1) |
| remove `vi.useFakeTimers()` in matcher.test.ts | "has no timeout..." fails (1) |
| remove `vi.useFakeTimers()` in tester.t4.test.ts | AC9 fails (1) |
| add a `setTimeout(...,1000)` that clears the pending combo | both AC 9 tests fail (2) |
| revert order bookkeeping to `current.has` | three tests in "reset before the first set" fail ((a), both (b)); (c) does not fail alone, because with `reset()` of all `current` stays populated; it is a regression guard only |

## Uncovered criteria
None.

## Handoff notes
Handoff accurate. The developer's commit has `[skip ci]`; CI results at the final head are recorded in the card summary (the report is markdown-only and cannot change the head after CI runs).
