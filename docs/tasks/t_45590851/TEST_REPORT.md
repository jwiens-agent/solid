# T19 TEST_REPORT (tester, card t_45590851)

Head tested: `3ce246a` (PR #40, draft, docs only: README, docs/OWNER_GUIDE.md, docs/ACCEPTANCE.md, packages/keymap/README.md, plus the two task docs). Clean clone in `~/scratch/t_45590851/clean` (deleted afterwards), TMPDIR=~/pwtmp.

## AC2: README followed from a clean clone
| Step | Result |
| --- | --- |
| `npm ci` | exit 0 |
| `npm run build` | exit 0 |
| `npm run typecheck` | exit 0 |
| `npm run lint` | exit 0 |
| `npm test` | exit 0: 110 files, 1807 tests passed |
| `npm run test:keymap` | exit 0: 27 files, 549 tests |
| `npm run check:keymap` | exit 0 |
| `TMPDIR=~/pwtmp npx playwright install firefox chromium` | exit 0 |
| `npm run e2e:chromium` | 177 passed |
| `npm run e2e:firefox` | 176 passed, 1 failed: `e2e/clipboard.spec.ts:125` AC3 |

Port 4173 was free for me, so the README's port note was not needed. I did not open `npm run preview` in a browser (the e2e runs use it).
Firefox AC3 re-run alone with `xvfb-run -a npx playwright test --project=firefox e2e/clipboard.spec.ts -g AC3`: fails again, `Error: page.goto: Target page, context or browser has been closed`. This matches the developer's report and ACCEPTANCE row A6 (marked FAIL, sandbox environment, not hidden). It is not a docs problem. The test passed in the CI Firefox runs cited. Follow-up for the owner: confirm it on the Mac.

## AC3: owner guide against the code
Dumped `registry.list()` (66 commands; 46 with default keys; 17 with a toolbar entry; contexts global and pastePreview) and compared with the guide by script.
- Every default key of every command appears in section 15 (including the 8 nudge and 10 paste.* keys, with the pastePreview marker): no missing key.
- Every command without keys is named in the list after the table: none missing.
- All 17 toolbar commands are in section 14 with the right group and name.
- `DEFAULT_GESTURES` (pan Middle, orbit Shift+Middle, zoom Ctrl+Middle, drawOnGround Alt+Left) equals section 11 rows; the T27 D1 limit and D46 note are in section 2 and 17.
- Topic list from the handoff step 5 has a section each (sections 2, 3, 6, 9, 10, 11, 12, 13, 17).
Missing items: none.

## ACCEPTANCE spot checks (named file and test exist)
A6.1 paste-preview AC3, A9 shared-shortcuts AC9, A10 prefs "stored before T24", A13.1 inspector AC7, A13 file.tester "T25 AC3", A5 selection "s r selects the whole room", A2 draw-ground AC3, A12/A7 keyboard AC4, A1 surfaces "single room", perf.spec.ts: all exist. Owner checklist O1 to O11: all `- [ ]`, none checked. Section 1 states head `6fcf9fa`. My numbers (1807 unit, 177 Chromium, 176/177 Firefox) match the document.

## Unclear in handoff
- The handoff's `registry.list()` field names are `defaultKeys` and `toolbar` (not `keys`/`tb`); the dump file path needs `~/scratch/t_45590851` to exist.
- I did not run the keymap-README heading comparison by node one-liner (blocked in my sandbox); `packages/keymap/test/readme.test.ts` runs inside `npm test` and passed.
- I did not click the README links to the two interface docs on GitHub; both files exist in the repo (297 and 139 lines).

## CI
The PR has no checks (docs-only paths skip CI): `gh pr view 40` shows an empty statusCheckRollup. Nothing pending.
