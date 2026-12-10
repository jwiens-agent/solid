# Tester report, fix round 1 (card t_08263fd2, PR #35)

Head reviewed: 1bed1bb. No new test files: the change is itself e2e specs.

| Check | Result |
|---|---|
| Diff: all five cursor polls return the accepted value, use `{ timeout: 10_000 }`, re-move on null (draw, draw-ground, file, file.tester, preferences) | pass |
| preferences `cursorAt`: null read re-moves and returns lastCursor (poll retries); accepts only a non-null cursor differing from lastCursor; no second read | pass |
| Comment wording fixed | pass |
| Wrong expected colour (smoke BACKGROUND blue 0x3b -> 0x4b, chromium) still fails: `got 43,48,59,255`, timeout 10 s | pass |
| Self-heal proof, Firefox under xvfb, scratch copy of draw.spec with `pointerleave` dispatched after the move: "two clicks" passes with the re-move and times out at 10 s without it | pass |
| CI `ci` on the final head | recorded in the card summary |

Commands:
- `npx playwright test e2e/smoke.spec.ts --project=chromium --workers=1` (colour mutation)
- `xvfb-run -a npx playwright test e2e/zz.*.spec.ts --project=firefox --workers=1 -g "two clicks"` (scratch specs, deleted)

Notes: Firefox needs `xvfb-run` in this sandbox. Scratch edits were reverted and no application or spec code changed. Uncovered criteria: none.
