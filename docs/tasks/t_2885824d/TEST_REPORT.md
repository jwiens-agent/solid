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
