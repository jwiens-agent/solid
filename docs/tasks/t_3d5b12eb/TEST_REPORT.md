# T8 test report (tester, card t_3d5b12eb)

Developer head 2ad26db. Added: `src/keyboard/t8.tester.test.ts` (9 unit cases), `e2e/keyboard.tester.spec.ts` (6 cases, run in Firefox and Chromium).

## Commands
- `npm ci`; `npm run typecheck`, `npm run lint`, `npm run check:keymap`, `npm run build`: all clean.
- `npm test`: 68 files, 1262 tests pass (developer's 1253 + my 9).
- `npm run e2e:firefox`: 32 pass. `npx playwright test --project=chromium`: 32 pass (26 developer + 6 mine each).

## Cases
| Case | Result |
|---|---|
| AC1 e2e Ctrl+Z then Undo click: one run each, sources keyboard, toolbar | pass (both browsers) |
| AC2 e2e combo panel for `k`: aria-live, 3 candidates with names, Backspace, Esc, nothing ran | pass (both) |
| AC3 e2e Inspector input typing runs nothing, no combo, Esc blurs | pass (both) |
| AC4 e2e apply + reload: Alt+u works, Ctrl+Z does not | pass (both) |
| AC5 e2e `k m` opens dialog, keys paused, Esc closes, Ctrl+Z works again | pass (both) |
| AC5 unit: dialog opens mid-combo → panel cleared, combo never runs afterwards | pass |
| AC5 unit: keys not consumed while dialog open | pass |
| AC5 unit: disabled command consumed, "… is not available now" | pass |
| AC5 unit: real defaults have no conflicts, contain R3.8 rows (undo, redo x2, u t, g s, k m) | pass |
| AC6 unit: ArrowUp idle → global, preview → context command only | pass |
| AC6 unit: disallowed global in preview consumed with "Finish or cancel the paste first"; allowed global runs | pass |
| AC7 e2e `u t` toggles units (status bar follows), `g s` toggles snap | pass (both) |
| AC8 unit: tableInputs contexts; apply binds in pastePreview; dispatcher Alt+j idle vs preview; reload from storage and import keep context; draft independent of current | pass |
| Stopped dispatcher runs nothing | pass |

## Uncovered criteria
None.

## Handoff notes
- Handoff is accurate. Units appear as `IP`/`SI` (upper case) in state, not `ip`.
- The developer's commit has `[skip ci]`; CI ran on my push.
- Developer left ~/scratch/t_3d5b12eb cache files (not a repo issue).
