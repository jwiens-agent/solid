# T1 test handoff: Scaffold and CI

Card: t_6c78d758. Branch: `feat/t1-scaffold-ci`. PR: see the card.

## Setup (exactly as typed, in a fresh copy of the PR head under $HOME, never /tmp)

```sh
git clone https://github.com/jwiens-agent/solid.git ~/t1-check && cd ~/t1-check
git checkout feat/t1-scaffold-ci
npm ci
mkdir -p ~/pwtmp && TMPDIR=~/pwtmp npx playwright install firefox chromium
```

Kill anything on port 4173 before each e2e run (`ss -ltnp | grep 4173`, then kill that pid).

## Full suite

```sh
npm run typecheck && npm run lint && npm test && npm run build && npm run check:keymap
npm run e2e:firefox
npm run e2e:chromium
```

Expected: typecheck and lint print no errors. `npm test`: **4 test files, 28 tests passed** (keymap project 1 file / 1 test; app project 3 files / 27 tests). `check:keymap` ends with `check:keymap OK (no dependencies)`. Each e2e run: `1 passed`.

## Test cases

1. **Keymap alone (criterion 3).** Run `npm run build -w @solid/keymap && npm test -w @solid/keymap`. Expect `packages/keymap/dist/index.js` and `index.d.ts` exist, and `1 passed`.
2. **Standalone check (criterion 3).** Run `npm run check:keymap`. Expect `imported @solid/keymap 0.0.0` then `check:keymap OK (no dependencies)`, exit code 0.
3. **A11 lint failure (criterion 3).** Replace the content of `packages/keymap/src/index.ts` with the line `import '../../../src/App';` followed by `export const VERSION = '0.0.0';`. Run `npm run lint`. Expect exit code 1 and the error `packages/keymap must not import from outside the package (A11): "../../../src/App"  local/keymap-boundary`. Restore the file with `git checkout packages/keymap/src/index.ts`. Also try `import 'react';` in the same file: expect the "has no dependencies" error.
4. **Rule B (D3).** Create `src/ui/Tmp.tsx` containing `import { replaceState } from '../core/store'; export { replaceState };`. Run `npx eslint src/ui/Tmp.tsx`. Expect a `no-restricted-imports` error. Delete the file. (Unit tests in `src/lint-rules.test.ts` cover this too.)
5. **Firefox e2e (criterion 4).** `npm run e2e:firefox`. Expect a line `[firefox] browser <version>, WebGL renderer: <string>` (sandbox: `browser 159.0, WebGL renderer: llvmpipe, or similar`) and `1 passed`. The run builds the app first.
6. **Chromium e2e (criterion 4).** `npm run e2e:chromium`. Expect `[chromium] browser <version>, WebGL renderer: ANGLE (... SwiftShader ...)` and `1 passed`.
7. **Dev server (criterion 5).** Run `npm run dev` in the background and open the printed URL in a browser. Expect a dark page with Toolbar (top), a viewport (centre) with a small "Combo" box at its bottom-left, Inspector (right) and Status (bottom). The viewport is a solid dark blue-grey (#2b303b) with no console errors. Stop the server.
8. **ci.yml review (criterion 1).** Read `.github/workflows/ci.yml` against PLAN §3.7: trigger `pull_request` on `main` only (no `push`, `schedule` or `workflow_dispatch`); `paths-ignore` `**/*.md` and `docs/**`; `concurrency` group `ci-${{ github.event.pull_request.number || github.ref }}` with `cancel-in-progress: true`; `permissions: contents: read`; exactly one job `ci` on `ubuntu-latest` with `timeout-minutes: 10`; npm cache via `setup-node` (Node 24); Playwright cache on `~/.cache/ms-playwright` keyed on OS and Playwright version; install with deps on a miss, `install-deps` on a hit; xvfb check; Firefox e2e; Chrome e2e with `if: ${{ !cancelled() }}`; upload of `playwright-report/` and `test-results/` on failure only, `retention-days: 7`.
9. **CI run (criterion 2).** On the PR's exact head, the `ci` job is green. Its log shows each step, and both e2e steps print a `browser <version>, WebGL renderer:` line (Firefox and Google Chrome versions). The PR body states job time, Firefox and Chrome versions.
10. **Versions (criterion 6).** The PR body lists vite, react, three, typescript, eslint, vitest and Playwright, matching `npm ls --depth=0`.

## Edge cases and failure paths

- Run `npm run e2e:firefox` with `DISPLAY` already set: it runs Firefox directly without xvfb-run.
- If Firefox reports no WebGL, install `libegl1 libegl-mesa0` with apt inside the sandbox and note it.
- Delete `dist/`, then run `npm run e2e:chromium`: it still works, because the Playwright web server builds first.
- Port 4173 already in use: the e2e run fails at once (`--strictPort`, no reuse). That is intended.
- Change the clear colour in `src/canvas/Viewport.tsx`: the e2e smoke test must fail on the pixel check.
- Typecheck note: TypeScript is 6.0.3, not 7, because typescript-eslint 8.75 supports TypeScript below 6.1 (D19).

## Round 1 changes (architect CHANGES): extra cases

11. **Keymap alone, outside the repo (criterion 3).** `mkdir -p ~/scratch-keymap && tar -C packages --exclude=dist --exclude=node_modules -cf - keymap | tar -C ~/scratch-keymap -xf - && cd ~/scratch-keymap/keymap && npm install && npm run build && npm test`. Expect `1 passed`; `packages/keymap/vitest.config.ts` is used (node environment, `test/**/*.test.ts`). `packages/keymap/package.json` has empty `dependencies` (none listed) and `vitest` and `typescript` in `devDependencies`.
12. **Per-browser output.** In a copy, change `0x2b` to `0x99` in `BACKGROUND` in `e2e/smoke.spec.ts`; run `npm run e2e:firefox` (expect 1 failed), restore the file, then run `npm run e2e:chromium` (expect 1 passed). Expect `playwright-report/firefox/index.html` and `test-results/firefox/` still exist, plus `playwright-report/chromium/`.
13. **Type import lint.** Put `export type A = typeof import('../../../src/App');` in `packages/keymap/src/index.ts`, run `npm run lint`: expect the A11 error. `typeof import('./other.js')` must not report. (Covered by two cases in `src/lint-rules.test.ts`.)
14. **Node 22.22.2.** On Node 22.22.2, `npm ci && npm test`: expect 28 passed. `npm ls` shows engines accepted; `package.json` `engines.node` is `^22.22.2 || ^24.15.0 || >=26.0.0` and README says the same.
15. **CI artifacts.** In `ci.yml`, the upload step is `if: failure()`, uploads `playwright-report/` and `test-results/`, `retention-days: 7`. CI stays on Node 24, no matrix.
16. **Browser version.** e2e output includes `browser <version>` for each project.
