# T2 Command API: test report

Base reviewed: developer commit ca86351 (PR #11). Tester file: `src/core/t2.tester.test.ts`.

## Cases (all PASS)
| Case | AC | Result |
|---|---|---|
| Duplicate id throws; `list()` has id/name/description/category/keyContext; unknown, disabled, bad-args (with message); `onRun` id/args/source | 1 | pass |
| Undo/redo: one step per transact, identical model object and selection after undo/redo, new transact clears redo, no-op adds no step, 500 cap drops oldest, `clear()` | 2 | pass |
| Every registered command runs with no args without throwing; `edit.undo`/`edit.redo` registered | 3 | pass |
| Rule B lint: temp `src/ui/ZzRuleB.ts` importing `replaceState` from `../core/store` gives `no-restricted-imports` (file removed afterwards) | 4 | pass (manual) |
| e2e `window.__solid.commands()` lists undo and redo, chromium and firefox | 5 | pass |
| Mode guard in `pastePreview`, opt-in modes, `setMode` no step | 6 | pass |
| `setProjectSettings` writes project and prefs, `setPrefs` prefs only, `setClipboard`, no steps | 7 | pass |
| Initial model is the rev 2 empty model; `northAngle` change is one step, undo gives 0; `DialogId` 'project' usable | 8 | pass |

## Commands
`npm run typecheck`, `npm run lint`, `npm test` (full suite: 87 tests pass, including my 7), `npm run build`, `npm run e2e:chromium` (3 pass), `npm run e2e:firefox` (3 pass). Rule B check: `npx eslint src/ui/ZzRuleB.ts`.

## Uncovered criteria
None. Note AC4 "the PR shows this once" is a PR presentation item; the existing `src/lint-rules.test.ts` plus my manual check cover the behavior.

## Handoff notes
Handoff was clear and accurate. Firefox e2e (not run by the developer) passes.

# Round 1 (architect required changes), head 240cb43

Tester file: `src/core/t2.round1.tester.test.tsx` (8 independent tests, all pass).

| Change | Case | Result |
|---|---|---|
| 1 useAppState | RTL object selector: no `console.error`, same object across re-render, updates after `setTool` | pass |
| 2 deep freeze | in-place `northAngle` write throws TypeError; state, undo depth, store/history listeners unchanged | pass |
| 2 deep freeze | writes to `site.name`, `selection`, top-level state throw; undo/redo restore identical frozen model | pass |
| 3a rule B | ESLint on in-memory files: `createContext` from ui and `undo` from canvas fail; `installUiPort` passes; `src/features/x/commands.ts` may import both | pass |
| 3b read-only predicates | predicate calling `setTool` throws naming the command from `isEnabled` and `run`; tool unchanged; `state`/`ui` readable | pass |
| 4 shared args | `"42"` gives `{n:42}` in isEnabled and run; `"abc"`: isEnabled false, run `bad-args` with message; omitted args ok | pass |
| 5 commit before notify | history and store listeners see `[42,T,F] [0,F,T] [42,T,F]`; throwing history listener in undo leaves model 0, canUndo false, canRedo true | pass |
| 6 README | `git diff e983a92 --stat -- README.md` empty | pass |
| 7 docs/PR body | owner guide has modes opt-in, Firefox/CI line, T17 `src/features/file/commands.ts` note; PR body has the lint error output for `replaceState` and `createContext` | pass (read) |

Commands: `npm run typecheck`, `npm run lint`, `npm test` (11 files pass, all tests pass), `npm run build`, `npm run e2e:chromium` (3 pass), `npm run e2e:firefox` (3 pass).
Uncovered criteria: none. Handoff note: TEST_HANDOFF case 13 was clear; the "Expected" line lists only older test files, which is harmless.

# Round 2 (architect required changes 1-6), head e7f5bda

Tester file: `src/core/t2.round2.tester.test.tsx` (17 tests, all pass). Existing tester files renamed by the developer to `t2.tester.test.ts` and `t2.round1.tester.test.tsx` (checked by case 6).

| Change | Case | Result |
|---|---|---|
| 1 useAppState | (a) selector closing over local state: `select`, then `null` after switching key to `dialog`, back; no `console.error` | pass |
| 1 | (b) `s => s.tool`: 0 extra renders for `setSelection([])` and `setPrefs({})`, exactly 1 for `setTool('drawBox')` | pass |
| 1 | (c) `{tool}` + `shallowEqual`: no re-render on `setSelection([])`, updates after `setTool`, no `console.error` | pass |
| 1 | (d) object selector without `isEqual`: renders, no loop, no `console.error` | pass |
| 1 | `shallowEqual` unit cases (objects, arrays, key sets, NaN, null, nested) | pass |
| 2 | `push`, `takeUndo`, `takeRedo` not exported from history; `record` still is | pass |
| 3 | `Float32Array` result throws TypeError; state identical, `undoDepth` 0, history listener not called; a later valid transact is step 1 | pass |
| 3 | JSDoc: state.ts mentions typed arrays and Map; command.ts (CommandContext) says "frozen in place" | pass |
| 4 | `import('../core/{store,history,context,context.ts,store.js}')` in `src/ui` and `src/canvas` gives `no-restricted-syntax` | pass |
| 4 | `import('../core/registry')` passes; static `getState` import from ui passes with no messages; `src/features/x/commands.ts` may `import()` context | pass |
| 5 | Owner guide check 6 mentions `northAngle = 5` and `Object.isFrozen` (read: console does not throw, value stays 0) | pass |
| 6 | `src/core` has `t2.tester.test.ts` and `t2.round1.tester.test.tsx`, no `tester.*` files | pass |

## Commands and results (sandbox, Linux, `npm ci` already done)
- `npm run typecheck`: clean.
- `npm run lint` (eslint + prettier): clean.
- `npm test`: 21 files, 295 tests passed, 0 failed, 0 skipped (includes my 17 new ones; main-plus-new, no count pinned in the handoff).
- `npm run build`: ok.
- `npm run e2e:chromium`: 3 passed, 0 skipped. Browser: Chromium 159.0.8154.6 (Playwright 1.65.2).
- `npm run e2e:firefox` (xvfb headed): 3 passed, 0 skipped. Browser: Firefox 159.0.
- `grep -nE "takeUndo|takeRedo|export function push" src/core/history.ts`: no output.
- `git diff e983a92 --stat -- README.md`: empty.
- CI browsers (Firefox, Chrome) and CI run link: see the CI section below.

## Uncovered criteria
None. All six required changes are covered. Rule B for static imports, deep freeze, read-only predicates, shared args and commit-before-notify remain covered by the round-1 tester file and the developer's hardening tests (all passing).

## Handoff notes
- Handoff was clear and accurate. The case 13e command `ls src/core/*.tester.test.*` matches.
- TEST_HANDOFF says the `CommandContext` freeze JSDoc is on the write methods; it is on the interface doc in `src/core/command.ts` (not context.ts). Fine.

## CI (head fced4d2, my tester commit on top of developer e7f5bda)
Run: https://github.com/jwiens-agent/solid/actions/runs/48183884793, job `ci`: success (1m14s). The next commit (bc935d4, report only) also ran CI (paths-ignore does not skip it because the PR also changes code): https://github.com/jwiens-agent/solid/actions/runs/48184192551, job `ci` success (1m21s). Later report-only commits change no code.
- vitest in CI: 21 files, 295 tests passed, 0 skipped.
- e2e Firefox 159.0 (headed under xvfb): 3 passed, 0 skipped.
- e2e Chrome 158.0.8127.88: 3 passed, 0 skipped.
