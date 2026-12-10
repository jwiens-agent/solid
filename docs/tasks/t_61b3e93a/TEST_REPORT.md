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

## Round 1 (head ae1a776)

New tests: `src/canvas/tools/drawBox.tester.r1.test.ts` (10 cases, all pass).

| # | Case | Result |
|---|------|--------|
| R1 | Default height 3.05 m in SI, 10 ft in IP (R5.1) | pass |
| R2 | `tool.select` after `room.drawBox` leaves the gesture idle with no corner (M1) | pass |
| R3 | Oblique ray through a taller neighbour's wall onto a lower roof gives ground; same ray without the neighbour gives the roof (D1) | pass |
| R4 | Vertical press on a taller roof gives its top; press on the lower roof gives its own (D1) | pass |
| R5 | Roof edges inclusive (6,6), (0,0); 6.001 outside is ground; no rooms is ground; upward ray gives ground | pass |
| R6 | Press where `down` switches the tool: up and click go to the owner, not the new tool (D2) | pass |
| R7 | Cancel goes to the owner (D2) | pass |
| R8 | Pending-replay path (left button bound to a gesture, no drag): replayed down switches the tool, up and click stay with the owner (D2) | pass |
| R9 | The next press goes to the new tool (D2) | pass |

The developer's own e2e specs cover the two real-input M1 cases (first corner, height phase) and the `keyboard.type` height entry; I ran them in both browsers.

### Commands (TMPDIR=$HOME/tmp)
- `npm run typecheck && npm run lint && npx prettier --check . && npm run check:keymap && npm run build`: clean.
- `npm test`: 81 files, 1417 tests pass.
- `npm run e2e:chromium`, `npm run e2e:firefox`: both 84 pass (chromium, firefox).

### Criteria coverage
All round-1 items 1–6 have a unit or e2e test. Item 7 (PR body sentence) is not testable; the PR body was checked by reading it.

### Handoff notes
Handoff followed without problems. Port 4173 had to be free for the e2e commands.
