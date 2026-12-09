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

## Round 1 (fix round, head c8fbb7d)
Commands (TMPDIR under $HOME/scratch): `npm run typecheck && npm run lint && npx prettier --check . && npm run check:keymap && npm run build` (all clean); `npm test` (68 files, 1271 tests pass); `npx playwright test --project=chromium` (33 pass); `npm run e2e:firefox` (33 pass). Port 4173 was free.

Architect items, each covered by an automated test that I ran:
1. Notices kept on success: dispatcher.test.ts "notices sent during a run are kept", shell.test.tsx StatusBar case. PASS
2. Corrupt keymap reported: bindings.test.ts (loadProblem without table()), e2e keyboard.spec.ts "a corrupt saved keymap is reported". PASS
3. apply validates, nothing changes on bad input: bindings.test.ts. PASS
4. Bad-args detail via RunEvent.message: dispatcher.test.ts "bad arguments". PASS
5. Toolbar aria-disabled and still clickable: shell.test.tsx. PASS
6. dialog.close covers every ModeKind: bindings.test.ts. PASS
7. Pause test mutation: I commented out `matcher.cancel()` in `pause()` (line 89); dispatcher.test.ts then fails 1 test ("a combo in progress is cancelled when a dialog opens"); restored, file unchanged. PASS
8. Renames: src/keyboard/t8.tester.test.ts, e2e/keyboard.tester.spec.ts present. PASS
9. ComboPanel comment only. PASS

Original acceptance criteria AC1-AC8 are still covered (cases above); no uncovered criteria. The handoff was accurate. CI result: see the card.
