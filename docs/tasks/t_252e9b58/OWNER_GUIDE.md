# Owner guide: poll e2e pixel reads

**What and why.** Firefox in CI (xvfb, software WebGL) sometimes reads the canvas before the first frame is drawn, so the smoke test saw the wrong colour (off by 43, limit 2) and a draw test got a null cursor. Those reads now retry for up to 10 s (`expect.poll`). A really wrong colour still fails. Tolerances are unchanged; no test retries were added.

**Check it.** `xvfb-run -a npx playwright test --project=firefox e2e/smoke.spec.ts --repeat-each=20` should pass 20/20. To see it still catches a wrong colour, change the blue byte of `BACKGROUND` in e2e/smoke.spec.ts and it fails with the colour it got.

**Files to read.** e2e/smoke.spec.ts (poll around the centre block), then the small `groundAt` change in e2e/draw.spec.ts, e2e/draw-ground.spec.ts, e2e/file.spec.ts.

**Limits.** navigation and selection already polled. Locally, Firefox clipboard AC3 fails on main too (browser closes in my sandbox); CI result is what counts.
