# T17 Save, Open, New: test report

Branch `feat/t17-save-open-new`, developer head 3391b91, PR #23.

## Commands run
```
npm ci; npx tsc -b; npx eslint .; npx prettier --check .      # clean
npx vitest run                  # 79 files, 1453 tests pass (before my tests)
npx vitest run src/model/project.tester.test.ts    # 6 pass
npm run build; npm run e2e:chromium; npm run e2e:firefox
```
Full e2e with my spec: chromium 83 passed, firefox 83 passed (80 + 3 mine).

## My tests
| Case | File | Result | AC |
| --- | --- | --- | --- |
| deriveSurfaces equal after reopen for R3, T2, ST3 | src/model/project.tester.test.ts | pass | 8 |
| Round trip with override, IP and SI, stable text | same | pass | 1 |
| northAngle -30 -> 330, 390 -> 30, extra keys ignored, missing -> defaults | same | pass | 7 |
| Saved JSON only has documented top-level keys, no surface/partner/boundary | same | pass | 7 |
| Bad northAngle (string, null, literal 1e999) and each out-of-range site field name the field | same | pass | 7 |
| fromProjectJson never throws on junk | same | pass | 1 |
| Cancelling the chooser: no change, no error | e2e/file.tester.spec.ts | pass both browsers | 3 |
| Open with unsaved changes asks nothing; -30 -> 330 in the browser | same | pass both | 5/7 |
| beforeunload cancelled when dirty, not after Save | same | pass both | 6 |

## Criterion coverage
AC1-AC10 are each covered by the developer's tests (see TEST_HANDOFF) and re-verified by running them; AC1, 7, 8 also by my unit tests. No uncovered criteria.

## Notes
- During one full chromium run, `file.spec.ts` AC9 failed once while one of my draft tests was hanging on a file chooser (I removed that draft test). AC9 then passed 8/8 repeated and in full runs on both browsers. Treated as caused by my draft test, not a defect.
- Handoff accurate; "expect 80" is now 83 with my tests. AC2 rooms come from `file.open {text}` (T11 not merged), as disclosed.

## Round 2 (head d1439ac): root cause of the Ctrl+O race

- Not a product defect. A probe with no retry, run 60 times in chromium, failed 5 times. In every failure the page had received Ctrl+O, the dispatcher had run `file.open`, and the hidden `<input type=file>` was in the DOM and clicked. Only Playwright's `filechooser` event was missing.
- Cause: Playwright turns file-chooser interception on asynchronously when `page.waitForEvent('filechooser')` is first called. A chooser opened right after that call can be missed. The dispatcher is attached synchronously in main.tsx before `__solid` exists, so the "key before dispatcher" explanation in the helper comment is wrong.
- Proof: with a `filechooser` listener registered before `page.goto`, the same probe passed 100/100.
- Still flaky after the developer's fix: e2e/file.spec.ts AC4 (line ~167, bare `waitForEvent('filechooser')` with Ctrl+O) failed 1 in 10 runs (`--repeat-each=10`, 4 workers). Only openThroughChooser retries.
- My own two bare waits (cancel and unsaved-open cases) failed the same way. I changed e2e/file.tester.spec.ts to queue choosers from a listener added in beforeEach: 120/120 pass at `--repeat-each=40`.

## Round 3 re-test (developer head 8780437)

- file.spec.ts no longer retries Ctrl+O; it uses a `page.on('filechooser')` queue registered before `page.goto`. Race was in Playwright, not the app (see Round 2).
- tsc, eslint clean. vitest: 80 files, 1459 tests pass.
- `npx playwright test --project=chromium --workers=4`: 83/83.
- `--repeat-each=20 --workers=4` over e2e/file.spec.ts and e2e/file.tester.spec.ts: chromium 220/220, firefox 220/220.
- All 10 acceptance criteria remain covered. CI result is recorded in the card summary.

## Round 4 (architect fix round 1), head e6ac609

No new test files: the developer's new tests cover items 1-5, and I checked them by mutation.

| Case | Result |
| --- | --- |
| Item 1: New takes SI / 0.5 / off from prefs after opening IP / 0.3048 / on. Mutation: hard-coded settings in `file.new` | fails as it should (1 failed), restored |
| Item 2: selection cleared by Open {text} and New (`setSelection` before) | present, pass |
| Item 3a/3b: picker load gives a second `file.open` run event (ran true); pastePreview gives ran false, reason 'mode'. Mutation: `openText` in `pickAndOpen` | both fail as they should, restored |
| Item 4: AC2 drawn with the mouse, undo available after reload and draw, unavailable after Ctrl+O, deep-equal | pass (chromium) |
| Item 5: "Save project" name; preferences `Save` locators exact | pass |
| Item 6: OWNER_GUIDE quotes "Discard the changes to the current project?", has the Save-clean limit, no T11 limit | present |

Commands (TMPDIR under $HOME):
```
npx tsc -b; npx eslint .; npx prettier --check .   # clean
npx vitest run                                     # 85 files, 1512 tests pass
npm run build; npm run check:keymap                # ok
npx playwright test --project=chromium (config copy on port 4195, deleted)  # 95 passed
```
Firefox e2e was not run locally; CI runs it. Uncovered criteria: none. Handoff: accurate.
