# T26 test handoff

Setup:
```sh
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_c2e2a10f
export TMPDIR=$HOME/tmp; mkdir -p $TMPDIR
npm ci
```
Cases:
1. AC1: `npx vitest run packages/keymap/test/t5.round5.test.ts` passes, 2 tests. Mutation: in `packages/keymap/src/dom.ts` change `if (editableCandidates(event).some((c) => isEditable(c))) dropPending();` to `dropPending();`. Rerun: both tests fail ("expected vi.fn() to not be called at all"). Revert with `git checkout packages/keymap/src/dom.ts`.
2. AC2: `packages/keymap/README.md`, DOM adapter section, has a bullet on moved hosts (detach and attach again) and one on iframes (attach inside the iframe's window).
3. AC3: `docs/tasks/t_af0452c7/OWNER_GUIDE.md` quick start `cd`s to the checkout root; `TEST_REPORT.md` last lines: Chromium = 3, exact-head CI = 4, detach on its own, link to run 48402210216.
4. AC4: `npm run typecheck && npm run lint && npx prettier --check . && npx vitest run && npm run build && npm run check:keymap`. Expect 96 files, 1626 tests passed (includes `packages/keymap/test/readme.test.ts`), `check:keymap OK`.
5. D45: workflow files unchanged (`git diff origin/main --stat` shows only docs, README and the one test).
6. CI `ci` must complete successfully on the final head.
