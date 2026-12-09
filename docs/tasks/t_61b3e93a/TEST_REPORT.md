# T11 test report (tester)

PR #22, branch `feat/t11-draw-box`, developer commit 5a4d6b1.

## Commands run
- `npm run typecheck && npm run lint` (tsc, eslint, prettier): clean.
- `npm test`: 77 files, 1375 tests pass (before my files); my file adds 3.
- `npx playwright test e2e/draw --project=chromium`: 10 pass.
- `npm run e2e:chromium`: 65 pass (62 developer + 3 mine).
- `npm run e2e:firefox`: 65 pass on three of four full runs. The first run had 2 failures
  (`draw.spec.ts` AC3 colour check and `smoke.spec.ts` WebGL canvas), straight after the chromium
  run on the same machine. Three reruns all passed 65/65, so I treat it as a one-off WebGL/llvmpipe
  flake under load. Worth watching: AC3 reads canvas pixels.

## Cases
| Case | File | Result |
|---|---|---|
| Developer e2e for AC1-AC5, refused height, legend (7) | e2e/draw.spec.ts | pass (both browsers) |
| parseHeight: `12'` = 3.6576 m; 0, -3, abc, empty refused | src/canvas/tools/drawBox.tester.test.ts | pass |
| room.drawBox bad args change nothing, no undo step | same | pass |
| room.drawBox has key `b` and a toolbar entry (AC5) | same | pass |
| Separate rooms stay external, 12 surfaces, no violations | e2e/draw.tester.spec.ts | pass |
| Offset partially shared wall: 2 internal walls, boundary `surface`, 1 partner each, no violations (AC2) | same | pass |
| Command with args returns tool to `select`, one room | same | pass |

## Acceptance criteria coverage
AC1-AC5 are each covered by the developer's e2e (both browsers) and by unit tests; AC2 also by my offset-wall case, AC5 also by my registry case. No uncovered criteria.

## Handoff notes
Handoff was accurate and followable. Counts (77 files / 1375 tests, 62 e2e per browser) matched.
