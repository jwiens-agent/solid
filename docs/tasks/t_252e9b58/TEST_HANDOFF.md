# Test handoff: poll e2e pixel reads (t_252e9b58)

Test-only change in e2e/ (smoke, draw, draw-ground, file specs). No src/ change.

## Setup
    npm ci
    export TMPDIR=$HOME/tmp-e2e && mkdir -p $TMPDIR
    # Firefox needs a display: prefix with xvfb-run -a on Linux
If port 4173 is busy locally, use a copy of playwright.config.ts with another port (do not commit it).

## Cases
1. Smoke polls (AC: no flake). `xvfb-run -a npx playwright test --project=firefox e2e/smoke.spec.ts --repeat-each=20` -> 20 passed (developer saw 20/20).
2. Smoke still checks the colour. Change BACKGROUND in e2e/smoke.spec.ts to `0x2b, 0x30, 0x6b` and run in chromium. Expected: fails after ~10 s with "the canvas shows the cleared background ... got 43,48,59,255". Revert after.
3. Cursor probe: `groundAt` in draw.spec.ts, draw-ground.spec.ts, file.spec.ts returns the value the poll accepted, so `topMapping` cannot hit a null second read. Run `e2e/draw.spec.ts` (T11 M1 test) in both browsers: all pass.
4. navigation.spec.ts and selection.spec.ts pixel reads were already inside expect.poll; unchanged.
5. Tolerances unchanged (smoke limit 2, alpha 255; draw `near` 4). No retries added.

## Full suite
    xvfb-run -a npx playwright test --project=firefox
    npx playwright test --project=chromium
Expected: chromium 155 passed. Firefox 151-154 of 155 in the developer's sandbox: `clipboard.spec.ts:125` (AC3 keyboard vs toolbar, Firefox browser closes) also fails on unmodified main here, and a few other specs failed once under load and passed on re-run. Not pixel related. CI is the judge: `ci` must complete green on the final head.

## Fix round 1 additions
Also changed: e2e/file.tester.spec.ts (`groundAt`) and e2e/preferences.spec.ts (`cursorAt`). Not touched: the paste-preview and shared-shortcuts specs (T15b).

6. Code read of `groundAt` (draw, draw-ground, file, file.tester) and `cursorAt` (preferences). Each cursor poll has `{ timeout: 10_000 }`, returns the value the poll accepted (no second read), and on a null read calls `page.mouse.move(x, y)` again. On a null read `cursorAt` re-moves the pointer and returns `lastCursor` (cannot pass the matcher, so the poll retries); `accepted` is set only from a non-null value that differs from `lastCursor`, so `lastCursor` never becomes "null". Tolerances unchanged.
7. Run both browsers on the changed specs (use `--workers=1` in Firefox locally):

       xvfb-run -a npx playwright test --project=firefox --workers=1 e2e/draw.spec.ts e2e/draw-ground.spec.ts e2e/file.spec.ts e2e/file.tester.spec.ts e2e/preferences.spec.ts
       npx playwright test --project=chromium e2e/draw.spec.ts e2e/draw-ground.spec.ts e2e/file.spec.ts e2e/file.tester.spec.ts e2e/preferences.spec.ts

   Expected: 36 passed each.
8. Self-heal proof (scratch copy, delete afterwards). Copy e2e/draw.spec.ts to e2e/heal.scratch.spec.ts. In `groundAt`, add `await page.evaluate(() => document.querySelector('canvas')!.dispatchEvent(new PointerEvent('pointerleave')));` after `await page.mouse.move(x, y);`. Run `xvfb-run -a npx playwright test --project=firefox --workers=1 e2e/heal.scratch.spec.ts -g "two clicks and a height"`. Expected: 1 passed. Delete the `if (!cursor) await page.mouse.move(x, y);` line and rerun. Expected: failure, "Timeout 10000ms exceeded while waiting on the predicate".
9. Wrong colour still fails (case 2) and Firefox smoke x20 gives 20 passed.

## Fix round 2 additions
Changed: `cursorAt` in e2e/preferences.spec.ts. On a null read it re-moves the pointer and returns `lastCursor` (not `''`), so the matcher fails and the poll retries. The four `groundAt` copies were re-checked: on null they return null, which fails `.not.toBeNull()`, so they were already correct. origin/main (b249cf4) merged in.

10. Self-heal proof for `cursorAt` (scratch copy, not committed). Copy e2e/preferences.spec.ts to e2e/heal.scratch.spec.ts and in `cursorAt` add `await page.getByTestId('viewport').evaluate((el) => el.dispatchEvent(new PointerEvent('pointerleave')));` right after the first `await page.mouse.move(x, y);`. Run `npx playwright test --project=chromium --workers=1 e2e/heal.scratch.spec.ts -g "a new grid size"` and the same with `xvfb-run -a ... --project=firefox`. Delete the scratch file afterwards.
    - Fixed code: developer result 1 passed in Chromium, 1 passed in Firefox (Playwright 1.65.2).
    - b2941f4 code with the same mutation: 1 failed in each, `TypeError: Cannot read properties of null (reading 'x')`.
    - Unmutated e2e/preferences.spec.ts with the fix: 9 passed in Chromium, 9 passed in Firefox.
    (Port 4173 was taken by another project in the sandbox, so the runs used a scratch config with port 4377.)
