# T26 test report

Head under test: eec5e62 (developer) plus the round-1 fix: the tester test file `t26.tidy.test.ts` is removed (SPEC A11) and the docs are fixed. No application code changed.

| Case | Result |
|---|---|
| AC1 mutation: `dom.ts` line 228 changed to an unconditional `dropPending();` → both round-5 tests fail ("expected vi.fn() to not be called at all, but actually been called 1 times"); reverted with `git checkout`, tree clean | pass |
| AC2 README states moved-host and iframe limits | pass |
| AC3 OWNER_GUIDE quick start from the checkout root | pass |
| AC3 TEST_REPORT numbering (Chromium = 3, exact-head CI = 4, detach on its own) and link to run 48402210216 | pass |
| AC4 full command chain | pass |
| D45 no workflow change (diff vs main touches only docs, README, tests) | pass |
| A11 package-only run: `git archive HEAD packages/keymap` into a scratch folder, then `npm install`, `npm run build`, `npm test` | pass: 27 test files, 549 tests |

Commands (round 1): `npm run typecheck`, `npm run lint` (includes prettier), `npx vitest run` (96 files, 1626 tests pass), `npm run build`, `npm run check:keymap` (`check:keymap OK`), all with TMPDIR under $HOME.

Browser versions: not applicable. T26 has no e2e, so no browser is involved.

Uncovered criteria: AC5 (close card t_11635abb when T26 merges) is a merge-time action, not testable here.

CI: exact-head `ci` on 908747f (all code and test changes; the only later commit changes this report): [run 48504363515](https://github.com/jwiens-agent/solid/actions/runs/48504363515), success. The tester checks the `ci` run on the final head in the PR checks.
