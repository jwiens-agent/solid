# T26 Keymap tidy-ups: owner guide

Kanban card: t_c2e2a10f

## What changed and why
Small clean-ups from the T5 review (backlog card t_11635abb). There is no behaviour change and no source change.
- One test now also checks that moving focus between two buttons does not end a pending shortcut.
- The keymap README now says two limits: an element-scoped attach does not follow a host moved between nested shadow roots (detach and attach again), and iframes are not observed (attach inside the iframe's own window).
- Two T5 documents were fixed (quick-start path, checklist numbering, CI run link).
- No CI step is added (D45): CI's `npm test` already runs the package tests through the root vitest projects, and `check:keymap` already checks the tarball. Another step would run the same tests twice and cost CI minutes.

## Run it on the Mac
```sh
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_c2e2a10f
npm test            # expect 96 files, 1626 tests passing
npm run check:keymap   # expect "check:keymap OK"
```
Checks:
1. `npx vitest run packages/keymap/test/t5.round5.test.ts` passes (2 tests).
2. Open `packages/keymap/README.md`, section "DOM adapter": two new bullets (moved host, iframes).
3. Open `docs/tasks/t_af0452c7/OWNER_GUIDE.md`: the quick start starts at the checkout root.
4. Open `docs/tasks/t_af0452c7/TEST_REPORT.md`, end: checklist reads Chromium = 3, exact-head CI = 4, detach on its own, with the CI run link.

## Files to read, in order
1. `packages/keymap/test/t5.round5.test.ts`: the two new lines of checks.
2. `packages/keymap/README.md`: the two new bullets.
3. `docs/tasks/t_af0452c7/OWNER_GUIDE.md` and `TEST_REPORT.md`: the fixes.

## Limits
The CI run link (48402210216) is built from the run id on this repo; I did not open it. Closing card t_11635abb happens when T26 merges.
