# T22 test report (tester)

Head under test: 9a589b8 (developer) plus tester files.

## Tester files
- `src/features/project/t22.tester.test.ts` (13 cases): AC1 (one undo step, undo/redo, no-op repeat, -30 -> 330, 400 -> 40, 360 -> 0, lat 91/-91, lon -181, tz 15, elev -301 m, NaN: bad-args naming the field and range, model unchanged), AC2 (applySettings with no args and openSettings open dialog `project`, no undo step). PASS.
- `e2e/project-settings.tester.spec.ts` (3 cases, chromium and firefox): AC3+AC4 (p s, type values, Save, Ctrl+Z, Ctrl+Y, Ctrl+S, reload, Ctrl+O via pre-armed chooser, model and dialog values equal); AC5 (lat 95 message and Save disabled, Cancel, Esc, clear latitude stores null); AC6 (toolbar, keys paused in dialog, `u t` then elevation shows metres). All PASS in both browsers.
- AC7 is covered by the developer's `src/ui/ProjectSettingsDialog.test.tsx` (passes in the full suite).

## Commands and results
- `npx vitest run`: 91 files, 1578 tests, all pass.
- `npx tsc -b && npx eslint . && npx prettier --check .`: clean.
- `npx playwright test --project=chromium`: 114 passed.
- `npm run e2e:firefox`: 114 passed.

## Criteria coverage
AC1 to AC7 all covered. None uncovered.

## Notes on the handoff
- Followed as written; port 4173 was free in my sandbox, so the default config worked.
- Flake: on one parallel (2 workers) Firefox run the developer's `clearing a field and saving stores null` test failed in `applyDenver`. It passed on single-worker and on the full Firefox run. Not reproduced.
- Unit tests use `openDialog` on the UI port, so `getState().dialog` stays null there; "dialog becomes project" holds only in the app.
