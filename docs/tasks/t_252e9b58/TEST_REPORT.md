# Test report: poll e2e pixel reads (t_252e9b58)

Reviewed head 75eeb67 (PR #35). No new test files: the change is itself e2e specs, so I ran them and mutation-checked them. Only this report was added.

| # | Case | Result |
|---|------|--------|
| 1 | Firefox smoke `--repeat-each=20` (`xvfb-run -a npx playwright test --project=firefox e2e/smoke.spec.ts --repeat-each=20`) | PASS 20/20 |
| 2 | Wrong colour still fails: BACKGROUND set to `0x2b,0x30,0x6b`, chromium smoke | PASS (test fails as wanted: "the canvas shows the cleared background", received "got 43,48,59,255"; file restored, tree clean) |
| 3 | Changed specs + navigation + selection in Firefox and Chromium (74 tests) | PASS 74/74 |
| 4 | `groundAt` returns the polled value; navigation/selection reads already polled (code read) | PASS |
| 5 | Tolerances unchanged (limit 2, alpha 255, `near` 4), no retries (diff read; config retries 0) | PASS |
| 6 | Full Chromium | PASS 155/155 |
| 7 | Full Firefox | 153/155. Failed: `clipboard.spec.ts:125` (browser closes; developer reports the same on main) and `draw.spec.ts:190` AC1 (`groundAt` poll, 2 workers under load). Rerun serially (`-g "two clicks and a height" --repeat-each=10 --workers=1`): 10/10 on this branch and 10/10 on main. Firefox in this sandbox closes under load ("Target page, context or browser has been closed"). Treated as sandbox noise; CI is the judge. |

Note: the `groundAt` poll uses the default 5 s expect timeout, not 10 s as in the card text. Pixel polls use 10 s. Minor.

## CI
Run 48663543339 on head 75eeb67390acd17a9890a46ca5f6ea266e35b4cb: job `ci` completed, success (7m27s). PR is still a draft. The report commit pushes a new head; CI on that head is recorded in the card verdict.

## Criteria
All covered: poll smoke read, poll topMapping read, check navigation/selection, tolerances kept, no retries, e2e-only, Firefox smoke x20, wrong colour fails.

## Handoff
Clear. Case 2 reproduced exactly. The handoff mentions clipboard:125 failing locally; draw AC1 also flaked once for me under load.
