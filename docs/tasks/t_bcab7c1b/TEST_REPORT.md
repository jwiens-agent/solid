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
