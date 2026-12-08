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

---

# Round 1 (architect CHANGES 1-6), tester run

Developer head tested: `1abd6a9`. Tester commit `4cfcd74` adds `src/round1.tester.test.ts` (13 cases). A later docs-only commit adds this report (CI skips docs-only changes, so the CI run below is on `4cfcd74`, the last commit with code).

## Local results (sandbox, Linux arm64)

Sandbox browsers: Firefox 159.0 (Playwright build), Chromium 159.0.8154.6. Google Chrome is not installed in the sandbox, so `e2e:chrome` is CI only.

| Check                        | Command                                                 | Result                                                                                 |
| ---------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| typecheck, lint, prettier    | `npm run typecheck && npm run lint`                     | clean                                                                                  |
| Unit suite, Node 26.13.1     | `npm test`                                              | 5 files, **41 passed** (developer's 28 plus my 13)                                     |
| Unit suite, Node 22.22.2     | `npx -y node@22.22.2 node_modules/vitest/vitest.mjs run` | 5 files, **41 passed**                                                                 |
| Build, standalone            | `npm run build && npm run check:keymap`                 | OK (`check:keymap OK (no dependencies)`)                                               |
| Firefox e2e                  | `npm run e2e:firefox`                                   | `[firefox] browser 159.0, WebGL renderer: llvmpipe, or similar`, 1 passed              |
| Chromium e2e                 | `npm run e2e:chromium`                                  | `[chromium] browser 159.0.8154.6, ... SwiftShader`, 1 passed                           |

## Handoff cases 11-16

| #    | Case                                                                                                                                                      | Result                                                                                                                                                                                                  |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11   | Keymap alone outside the repo: copied `packages/keymap` (no dist, no node_modules) to `~/scratch-keymap-tester-<pid>`, `npm install && npm run build && npm test` | PASS, `1 passed`. No `dependencies`; devDependencies are typescript and vitest. Automated: "keymap is self-contained" (3 cases)                                                                        |
| 12   | Per-browser output: BACKGROUND set to 0x99, `npm run e2e:firefox` (1 failed), restored with git checkout, `npm run e2e:chromium` (1 passed)              | PASS. `playwright-report/firefox/index.html`, `test-results/firefox/` and `playwright-report/chromium/index.html` all exist. Automated: per-project scripts and outputDir (3 cases), upload step (1 case) |
| 13   | TSImportType lint                                                                                                                                         | PASS. Via eslint stdin: outside `typeof import('../../../src/App')` gives the A11 error; `import('react')` fails; local `import('./other.js')` passes. Developer's two unit cases also pass            |
| 14   | Node 22.22.2 `npm test`                                                                                                                                   | PASS (41 here; 28 before my file). Automated: engines value and README agree, CI has no matrix                                                                                                          |
| 15   | CI artifacts                                                                                                                                              | PASS (`if: failure()`, both folders, retention-days 7, Node 24 only)                                                                                                                                    |
| 16   | Browser version printed                                                                                                                                   | PASS locally and in CI (below). Automated: smoke spec uses `browser.version()`                                                                                                                          |
| 1-10 | Earlier cases                                                                                                                                             | Still pass (full suite and e2e above). Case 7 (dev server) not re-run; no UI code changed                                                                                                              |

Change 6 (owner guide): automated check that it says 28 tests, PRs to `main`, skips docs-only changes, Checks tab.

## CI results (GitHub Actions, exact head `4cfcd74250aa17bc6afb70996ce69f4a692810b8`)

Run: https://github.com/jwiens-agent/solid/actions/runs/48156132796

| Check              | Result                                                   |
| ------------------ | -------------------------------------------------------- |
| `ci` (only job)    | **pass**, job time 1m38s (20:38:51 to 20:40:29 UTC)      |

CI e2e log lines:

- `[firefox] browser 159.0, WebGL renderer: llvmpipe, or similar`
- `[chrome] browser 158.0.8127.88, WebGL renderer: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` (Google Chrome 158.0.8127.88)

## Acceptance criteria

All six architect changes are covered by at least one automated test or a run recorded above. Nothing uncovered. I updated the PR body with the CI figures.

## Unclear or wrong in the handoff

- Test count: the owner guide says 28, which is the developer's count. With tester files the suite is 41. Nit.
- Node 22.22.2 is not installed in the sandbox; I used `npx -y node@22.22.2` to run vitest directly.
- Lint-rule tests print a deprecation warning: "The 'argument' property is deprecated on TSImportType nodes. Use source instead." The rule still works. Non-blocking.
- Case 12 says to edit `smoke.spec.ts` in a copy; I edited the worktree and restored it with `git checkout`.
