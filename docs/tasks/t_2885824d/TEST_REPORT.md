# T2 Command API: test report

Base reviewed: developer commit ca86351 (PR #11). Tester file: `src/core/tester.t2.test.ts`.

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
