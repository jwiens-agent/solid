# Test report: T19 fix round 1 (docs only), head 70de960

Verdict: PASS. Docs only, so CI skips by design; the PR has no checks (nothing pending).

| # | Item | Result | How checked |
|---|---|---|---|
| 1 | M1 section 16 | PASS | `e2e/owner-guide-s16.tester.spec.ts` follows steps 1-3 as written: remove the Ctrl+z chip, add Ctrl+Shift+U, Save. Ctrl+Shift+U undoes and Ctrl+Z does not; same after reload and after Export, Reset all, Import, Save. It also shows that adding alone keeps the Ctrl+z chip (append). Firefox and Chromium pass. |
| 2 | m1 status bar | PASS | Matches `src/ui/StatusBar.tsx` (last command and result, message, units, Snap on/off); the test asserts no "grid" text. |
| 3 | m2 README links | PASS | Every relative link in README resolves to an existing file. |
| 4 | m3 port recipe | PASS | Held port 4173 with another server, copied the config to `playwright.port.config.ts` in the repo root with 4177 in all places, ran `npm run e2e:chromium -- -c playwright.port.config.ts e2e/navigation.spec.ts`: 7 passed. Copy deleted, not committed. |
| 5 | n3 Reset wording | PASS | Text read; matches `ShortcutManager.tsx` (Reset all and import restore). |
| 6 | n2 orbit pivot | PASS | Matches `orbitPivot` / `selectionOrModelBounds` in `src/canvas/camera.ts` (a surface counts as its own box). |
| 7 | n6 mapping | PASS | Line 47: T27 in A10/A13 (both rows cite T27), T28 in A6.1 (row cites T28), T26 in A14 (row names it). Line 11 cites the tester's TEST_REPORT re-run. |
| 8 | DN2 A6 closure | PASS | Rule in section 1 and the A6 row, sandbox FAIL still visible, O2 has the Mac command. |

n1 and n4 are present in the guide. n5 skipped (optional).

Commands: `git diff --name-only origin/main | grep -v '\.md$'` (empty before my commit); `npm run e2e:chromium` and `npm run e2e:firefox` with `-c playwright.port.config.ts e2e/owner-guide-s16.tester.spec.ts` (2 passed each); prettier and eslint clean on the new spec.

Full suite: not re-run. No application code changed since the round-0 report (1807 unit, 177 e2e); the developer's commit changes only .md files.
Uncovered criteria: none. Handoff: clear and correct.
