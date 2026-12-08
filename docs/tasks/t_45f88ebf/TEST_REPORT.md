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
