# T16 Shortcut manager: test report

Branch feat/t16-shortcut-manager, developer head 154e270, PR #20.

## Commands run

```sh
export TMPDIR=$HOME/tmp
npm run typecheck && npm run lint && npm test --silent && npm run build && npm run check:keymap   # all clean
npm run e2e:chromium    # 44 passed
npm run e2e:firefox     # 44 passed
npx vitest run          # 70 files, 1290 tests passed
```

Port 4173 was free in my sandbox, so the committed Playwright config worked as is.

## Tester files

- `src/features/keymap/keymap.tester.test.ts` (4 unit cases)
- `e2e/shortcut-manager.tester.spec.ts` (4 cases, run in both browsers)

| # | Case | Result |
|---|------|--------|
| 1 | keymap.apply applies valid overrides | pass |
| 2 | keymap.apply with bad key text: `bad-args`, names edit.redo, bindings unchanged | pass |
| 3 | keymap.apply without args is `disabled`; unknown field, array overrides, non-object rejected | pass |
| 4 | Empty list unbinds; empty overrides restore defaults | pass |
| 5 | e2e: bad keymap.apply through `__solid.run` leaves bindings unchanged | pass (chromium, firefox) |
| 6 | e2e: search "undo" shows edit.undo, hides view.home (AC3 first half) | pass (both) |
| 7 | e2e: no pan/orbit/zoom row, context tag on every chip, Preferences note (AC6) | pass (both) |
| 8 | e2e: with manager open Ctrl+Z does nothing, Esc closes, nothing saved (AC4) | pass (both) |

The developer's own tests (15 component tests incl. AC7, 7 e2e tests x 2 browsers) also pass.

## Acceptance criteria coverage

- AC1 rebind/reload/export/reset/import: developer e2e. Covered. Deviation: uses grid.toggleSnap and units.toggle because edit.copy and selection.selectRoom do not exist yet (T14/T15a); the plan's literal commands cannot be tested now.
- AC2 conflict: developer e2e.
- AC3 search by name and by keys: developer e2e, my case 6 (name only).
- AC4: developer e2e and my case 8.
- AC5 Reset one: developer e2e.
- AC6: developer e2e and my case 7.
- AC7: developer component test.

No criterion is uncovered. I did not re-implement the capture-search, conflict, Reset and import/export flows in tester files; I ran the developer's tests for them and they pass in both browsers.

## Handoff notes

The handoff was accurate and could be followed. Not verified: plain Esc cannot be recorded as a shortcut (recorder design, flagged to the architect by the developer).

## CI

See the verdict on the card for the CI check results on the final head.

## Round 1 (card t_6358e9a8), head 487b3dc plus this commit

New file: `e2e/shortcut-manager.round1.tester.spec.ts` (5 cases, chromium and firefox, all pass):

| Case | Result |
|---|---|
| Item 3: Preferences link opens directly with a clean draft | pass |
| Item 3: with unsaved changes it asks; Keep editing keeps the draft; Discard opens Preferences, nothing saved | pass |
| Item 4: capture hint says plain Esc cannot be recorded and names Reset, Reset all, import; Esc cancels capture only, second Esc closes | pass |
| Item 2: keyboard only, Alt+C then Enter adds a chip; Alt+C then Esc adds none | pass |
| Item 1 (real app): `view.orbitToSelection` listed, no gesture ids | pass |

Item 1 mutation: adding `test('view.pan', undefined)` to the component test setup makes "shows the paste-preview note and no pan, orbit or zoom entry" fail (1 failed, 19 passed); reverted.

Commands: `npm run typecheck && npm run lint && npm test --silent && npm run build && npm run check:keymap` (clean); `npx vitest run` (76 files, 1367 tests pass, includes the developer's component tests for items 2-4 against T10's real commands); `npx prettier --check .` clean; `npm run e2e:chromium` (72 passed, 67 plus my 5); `npm run e2e:firefox` (72 passed).

Uncovered criteria: none. Not verified by me: the OWNER_GUIDE manual check "remove Esc from Clear selection" (command not registered on this branch; the developer's component test uses `test.e`). Handoff was accurate.
