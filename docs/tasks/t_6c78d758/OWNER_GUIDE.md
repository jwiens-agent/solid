# T1 owner guide: Scaffold and CI

## What changed and why

solid now has a working skeleton. There is an empty app (toolbar, viewport, Inspector, status bar, combo panel, dialog host) and an empty `@solid/keymap` package. Every pull request now runs one CI job that checks types, lint, unit tests, the build, the keymap package on its own, and a smoke test in Firefox and Chrome. Later tasks fill in the stubs. Lint already forbids the two things the plan cares most about: the keymap package importing from the app (A11), and UI code writing state directly (rule B).

## Run it on the Mac

```sh
cd ~/hermes-workspace/repos/solid   # or your checkout of the branch feat/t1-scaffold-ci
npm ci
npm run dev
```

Open the URL it prints. Expect the layout regions and a dark blue-grey viewport.

## Manual checks

1. `npm run typecheck && npm run lint && npm test`: no errors, 28 tests pass (4 test files).
2. `npm run build && npm run check:keymap`: ends with `check:keymap OK (no dependencies)`.
3. A11 demo: put `import '../../../src/App';` at the top of `packages/keymap/src/index.ts` and run `npm run lint`. It fails with `packages/keymap must not import from outside the package (A11)`. Undo with `git checkout packages/keymap/src/index.ts`.
4. `npx playwright install firefox chromium`, then `npm run e2e:chromium`. A headed Firefox window opens briefly with `npm run e2e:firefox`. Each prints `browser <version>, WebGL renderer: ...` and `1 passed`.
5. On the PR page, the `ci` check is green and its log has all the steps.

## Files worth reading, in order

1. `.github/workflows/ci.yml`: the whole CI job.
2. `package.json`: scripts and workspace setup.
3. `eslint.config.js`: rule B (store imports) and rule C (keymap boundary, a small local rule).
4. `packages/keymap/` (`package.json`, `src/index.ts`, two tsconfigs): the standalone package. `tsconfig.build.json` makes `dist/`.
5. `scripts/check-keymap-standalone.mjs`: packs and installs the package in a fresh folder.
6. `playwright.config.ts`, `scripts/e2e-firefox.mjs`, `e2e/smoke.spec.ts`: e2e setup and the smoke test.
7. `src/App.tsx`, `src/ui/*`, `src/canvas/Viewport.tsx`: the layout stubs and the WebGL clear.
8. `src/lint-rules.test.ts`: tests that the lint rules reject and allow the right imports (including `typeof import(...)` types).
9. `packages/keymap/vitest.config.ts`: the package's own test config; the root `vitest.config.ts` reuses it as the `keymap` project.

## Known limits

- TypeScript is 6.0.3, not 7.0, because typescript-eslint does not yet support 7 (D19).
- The Viewport uses `preserveDrawingBuffer` so the smoke test can read a pixel. T9 may remove it.
- Rule B guards the store by module path (`core/store`, `core/history`). T2 creates those files, so the rule is only exercised by unit tests until then.
- `e2e:firefox` opens a visible Firefox window on a Mac (it is headed on purpose).
- Chrome (real Google Chrome) runs only in CI. It was not run in the sandbox.
- CI runs on pull requests to `main` only and skips changes that touch only `*.md` or `docs/`. The `ci` job time, the Firefox and Chrome versions and the run link are in the PR body (and on the PR's Checks tab, under the `ci` job). Node: `engines.node` is `^22.22.2 || ^24.15.0 || >=26.0.0`; CI runs Node 24 only.
- Reports: each browser writes `playwright-report/<project>/` and `test-results/<project>/`. CI uploads both only when a step fails, kept 7 days.
