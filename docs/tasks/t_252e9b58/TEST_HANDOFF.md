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
