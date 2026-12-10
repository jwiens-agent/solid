# Owner guide: poll e2e pixel reads

**What and why.** Firefox in CI (xvfb, software WebGL) sometimes reads the canvas before the first frame is drawn, so the smoke test saw the wrong colour (off by 43, limit 2) and a draw test got a null cursor. Those reads now retry for up to 10 s (`expect.poll`). A really wrong colour still fails. Tolerances are unchanged; no test retries were added.

**Check it.** `xvfb-run -a npx playwright test --project=firefox e2e/smoke.spec.ts --repeat-each=20` should pass 20/20. To see it still catches a wrong colour, change the blue byte of `BACKGROUND` in e2e/smoke.spec.ts and it fails with the colour it got.

**Files to read.** e2e/smoke.spec.ts (poll around the centre block), then the small `groundAt` change in e2e/draw.spec.ts, e2e/draw-ground.spec.ts, e2e/file.spec.ts.

**Limits.** navigation and selection already polled. Locally, Firefox clipboard AC3 fails on main too (browser closes in my sandbox); CI result is what counts.

## Fix round 1 (architect review of PR #35)

- **Two more copies fixed.** `groundAt` in e2e/file.tester.spec.ts and `cursorAt` in e2e/preferences.spec.ts still read the cursor a second time after the poll. Both now return the value the poll accepted. On a null read, `cursorAt` moves the pointer again and returns `lastCursor`, which can never pass the `.not.toBe(lastCursor)` matcher, so the poll retries; it accepts only a non-null cursor that differs from the last one, and `lastCursor` never becomes "null".
- **10 s timeout** on every cursor poll (draw, draw-ground, file, file.tester, preferences).
- **Self-heal.** The cursor is null when the tracker was cleared (pointerleave or an out-of-canvas event) or when the ray misses the ground. On a null read each poll now calls `page.mouse.move(x, y)` again before the next attempt, so a cleared tracker no longer turns into a timeout. Tolerances and assertions are unchanged.
- **Comments** now say why the cursor can be null (the old "a second read can race a frame" wording was wrong).
- **Check the self-heal.** In a scratch copy of e2e/draw.spec.ts, add `await page.evaluate(() => document.querySelector('canvas')!.dispatchEvent(new PointerEvent('pointerleave')))` right after the first `page.mouse.move` in `groundAt`. With the re-move line the test "two clicks and a height" passes in Firefox. With `if (!cursor) await page.mouse.move(x, y);` removed it times out after 10 s. (Done by the developer, see TEST_REPORT.)
- **Files to read, in order:** e2e/file.tester.spec.ts and e2e/preferences.spec.ts (the real fixes), then `groundAt` in the draw, draw-ground and file specs.
- **Limit.** Local Firefox in this sandbox sometimes closes the browser with 2 workers; use `--workers=1`. CI is the judge.
