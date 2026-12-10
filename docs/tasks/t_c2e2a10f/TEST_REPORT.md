# T26 test report

Head under test: eec5e62 (developer) plus the tester commit (new test file and this report only; no application code).

| Case | Result |
|---|---|
| AC1 round-5 test has the new check between the two focus moves (`packages/keymap/test/t26.tidy.test.ts`) | pass |
| AC1 mutation: `dom.ts` line 228 changed to an unconditional `dropPending();` → both round-5 tests fail ("expected vi.fn() to not be called at all, but actually been called 1 times"); reverted with `git checkout`, tree clean | pass |
| AC2 README states moved-host and iframe limits | pass |
| AC3 OWNER_GUIDE quick start from the checkout root | pass |
| AC3 TEST_REPORT numbering (Chromium = 3, exact-head CI = 4, detach on its own) and link to run 48402210216 | pass |
| AC4 full command chain | pass |
| D45 no workflow change (diff vs main touches only docs, README, tests) | pass |

Commands: `npx vitest run packages/keymap/test/t26.tidy.test.ts packages/keymap/test/t5.round5.test.ts` (6 pass); `npm run typecheck && npm run lint && npx prettier --check . && npx vitest run && npm run build && npm run check:keymap` → 97 files, 1630 tests pass (includes readme.test.ts), `check:keymap OK`.

Uncovered criteria: AC5 (close card t_11635abb when T26 merges) is a merge-time action, not testable here. Handoff: accurate; the 96 files / 1626 tests figure becomes 97 / 1630 with the tester file. I did not verify the content of run 48402210216 itself.
CI: see PR checks (recorded in the card verdict).
