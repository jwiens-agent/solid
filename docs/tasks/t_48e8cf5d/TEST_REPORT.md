# T21 test report (tester)

PR #17, developer head 0b3483b. Sandbox: Linux, 6 GB RAM, /tmp full (TMPDIR=$HOME/tmp).

## Added tests
`src/prefs/t21.tester.test.ts` (independent of the developer's tests, written from the plan's AC1-AC4).

| Case | AC | Result |
| --- | --- | --- |
| serialize/parse round trip with gestures | 1 | pass |
| invalid units, grid 0/-2, snap "yes", reserved gesture, unknown gesture: default + message | 1 | pass |
| valid fields kept beside an invalid one | 1 | pass |
| bad JSON, null, [], wrong format, version 2: all defaults + message, no throw | 1 | pass |
| built-in defaults IP / 0.3048 / snap on | 1, 4 | pass |
| throwing storage in loadPrefs | 1 | pass |
| units.toggle, grid.setSize 0.5, grid.toggleSnap: settings+prefs together, no undo step | 2 | pass |
| grid.setSize refuses 0, -1, NaN, state object unchanged | 2 | pass |
| setGestures refuses Left/Right, message cites R4.4 | 3 | pass |
| conflict refused; Middle accepted after pan moved; Alt+Right, Ctrl+Shift+Left; project untouched; resetGestures | 3 | pass |
| initialStateFromPrefs for stored SI/0.5/off and for defaults | 4 | pass |
| saver: no write when unchanged, writes only `solid.prefs.v1`, failing write reported once | 1, 4 | pass |

## Commands and results
- `npx tsc -b`: exit 0. `npx eslint .` and `npx prettier --check .`: clean.
- `npx vitest run src/prefs src/features/prefs`: 4 files, 102 passed. My new file: 25 passed.
- Full `npx vitest run --maxWorkers=2` (before adding my file): 826 passed, 8 failed. The 8 failures are in older tester files (`src/round1.tester.test.ts`, `src/scaffold.tester.test.ts`, `src/model/t7.tester.test.ts`). They time out at 5 s (and 120 s for the t7 random test) because they call ESLint, which takes ~55 s here. They fail the same way when run alone. They do not touch T21 files. CI is the check for them.
- e2e `e2e/prefs.spec.ts`: chromium 8/8 pass; firefox 8/8 pass. The port 4173 was held by another project's preview server and headed Firefox could not get a display (/tmp full), so I used a temporary copy of the playwright config (port 4183, Firefox headless) and deleted it. Real Chrome (`channel: chrome`) is not installed; it is left to CI.

## AC coverage
AC1-AC4 are covered by unit tests (developer's and mine). AC5 and AC6 by the e2e spec (reload, `solid.keymap.v1` untouched and removal does not change prefs, corrupt storage gives defaults and exactly one notice). No uncovered criteria.

## Handoff notes
- Handoff steps work as written. The full-suite command needs more memory and time than a small sandbox has (vitest runs ESLint-based tests); the instruction "no pinned counts" is fine.
- I did not run a mutation check myself (my sandbox blocked editing app code via script; also out of role).
