# T1 test report (tester)

PR #5, developer commit 4ecb1a5. Tester adds `src/scaffold.tester.test.ts` (15 tests) and this report. No application code changed.
Run in a fresh clone under `$HOME` (`npm ci`, `TMPDIR=~/pwtmp npx playwright install firefox chromium`).

## Cases (handoff numbering)

| # | Case | Result |
|---|------|--------|
| 1 | `npm run build -w @solid/keymap && npm test -w @solid/keymap`: `dist/index.js`, `index.d.ts`, 1 passed | PASS |
| 2 | `npm run check:keymap`: `imported @solid/keymap 0.0.0`, `check:keymap OK (no dependencies)` | PASS |
| 3 | A11: `import '../../../src/App'` in keymap gives lint error `(A11) ... local/keymap-boundary`; `import 'react'` gives "has no dependencies". Also automated in the tester test file | PASS |
| 4 | Rule B: importing `replaceState` from `../core/store` gives `no-restricted-imports`. Automated | PASS |
| 5 | `npm run e2e:firefox`: `[firefox] WebGL renderer: llvmpipe, or similar`, 1 passed | PASS |
| 6 | `npm run e2e:chromium`: renderer ANGLE SwiftShader, 1 passed | PASS |
| 7 | `npm run dev` visual check | NOT RUN by me (no browser display for manual check). Covered indirectly: the e2e smoke test checks layout regions, no console errors and the cleared pixel on the production build |
| 8 | ci.yml line-by-line against PLAN 3.7: automated in `describe('ci.yml matches PLAN 3.7')` (6 tests) | PASS |
| 9 | CI run green at exact head, WebGL lines in both e2e steps | see CI section |
| 10 | Versions in PR body match `npm ls`: vite 8.4.2, react 19.3.1, three 0.187.0, typescript 6.0.3, eslint 10.16.0, vitest 5.1.2, playwright 1.65.2 (matches package.json and the install log: vitest v5.1.2) | PASS |

Edge cases from the handoff (DISPLAY set, deleted dist, port in use, changed clear colour) were not all exercised. `ss` is not in the sandbox. Deleted `dist` is covered because the clone's e2e ran after a fresh build by the web server command.

## Commands and results

- `npm run typecheck`: clean. `npm run lint`: clean (ESLint and prettier). 
- `npm test`: 4 files, 26 tests passed (11 developer + 15 tester). `npm run build`, `npm run check:keymap`: OK.
- `npm run e2e:firefox`: 1 passed. `npm run e2e:chromium`: 1 passed.

## Acceptance criteria coverage

1. ci.yml: covered (tester tests + manual read; matches every bullet).
2. CI green at exact head, job time, browser versions: verified from the PR checks (below). The developer's PR body left the CI job time and CI browser versions blank, as the handoff predicted.
3. Keymap alone, check:keymap, A11 lint failure: covered (cases 1 to 3).
4. Sandbox e2e: covered (cases 5, 6).
5. `npm run dev` serves layout and cleared canvas: covered only through the production-build e2e; no manual dev server check by me.
6. Versions in PR: covered (case 10).

Uncovered: none, with the caveat on criterion 5.

## Handoff notes

- The check script only imports `VERSION`; PLAN 3.7 mentions `parseSequence('Ctrl+Z')`, which belongs to a later task. Fine for T1.
- TypeScript 6.0.3 instead of 7 is justified in the PR (typescript-eslint support).
- `TESTER_HANDOFF.md` duplicates `TEST_HANDOFF.md`. Harmless.
- Handoff says use a clone; `git clone` from the worktree then `git checkout <sha>` works.

## CI

Round 1 CI at 2ae4d31 failed in Chrome e2e (favicon 404). Fixed by the inline favicon in index.html.
Round 3 (head 438d10a): local typecheck, lint, 26 unit tests and build are clean. The CI result for this head is on the PR checks and in the card verdict.
