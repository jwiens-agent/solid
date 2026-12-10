# Test report: fix round 2 (card t_fc01d190), head 4ba97fe

Browsers: Playwright 1.65.2, Chrome for Testing 159.0.8154.6 (chromium v1255), Firefox 159.0 (v1572, headed under `xvfb-run -a`). A scratch config only changed the port (4173 -> 4377); not committed.

| Case | Result |
|---|---|
| `e2e/preferences.spec.ts`, Chromium + Firefox (`xvfb-run -a npx playwright test -c <scratch> e2e/preferences.spec.ts --project=firefox --project=chromium`) | 18 passed (9 per browser) |
| Mutation: `pointerleave` dispatched on the viewport canvas after the first `page.mouse.move` in `cursorAt` ("a new grid size…"), fix 4ba97fe | Chromium 1 passed, Firefox 1 passed |
| Same mutation on b2941f4's `preferences.spec.ts` | Chromium 1 failed, Firefox 1 failed, `TypeError: Cannot read properties of null (reading 'x')` |
| Code read: `cursorAt` returns `lastCursor` on null, `accepted` set only from a non-null differing value | pass |
| Three doc claims (OWNER_GUIDE:13, TEST_HANDOFF:26, t_08263fd2 TEST_REPORT:8) now read correctly | pass |

The mutation was applied to the working copy and reverted with `git checkout`; nothing mutated is committed.

Pitfall: `sed` on the first `await page.mouse.move(x, y);` hits an earlier helper (line 78), where the mutation is a no-op and b2941f4 wrongly passes. Insert after the second occurrence (inside `cursorAt`).

Full suite (sandbox): `npx vitest run` 1687 passed, 1 failed: `src/scaffold.tester.test.ts` rule B, exit 137 (SIGKILL of a lint subprocess in the sandbox; this change touches only e2e/ and docs). The full Playwright run was killed by the sandbox (`Killed`), so the full e2e suite is gated by CI.

Acceptance: all three required changes covered; the `groundAt` copies are correct (null fails `.not.toBeNull()`). No uncovered criteria. Handoff step 10 works as written.
