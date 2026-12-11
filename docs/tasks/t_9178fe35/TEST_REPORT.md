# T28 test report (tester, round 0)

Head under test: 62bb903 (developer). Browsers (Playwright 1.65.2): Chromium 159.0.8154.6, Firefox 159.0. I added no new test files: the developer's tests (`e2e/focus.spec.ts`, `Viewport.test.tsx`, `drawBox.test.ts`, `paste-preview.spec.ts`) cover every case in the handoff, so I ran them and the mutations.

## Cases
| # | Case | Result |
|---|------|--------|
| 1 | Viewport unit: press blurs outside, keeps inside | pass |
| 2 | e2e surface type list (AC1), both browsers | pass |
| 3 | e2e typed Inspector width (AC1), both browsers | pass |
| 4 | e2e focused toolbar button (AC2), both browsers | pass |
| 5 | e2e height prompt keeps focus (AC3), both browsers | pass |
| 6 | drawBox n5 Esc during paste preview (AC4) | pass |
| 7 | n6 no `as never` in clipboard/commands.ts (grep empty), typecheck, lint (AC5) | pass |
| 8 | R1 orbit view direction (AC6), both browsers | pass |
| 9 | R2 owner guide wording | pass (diff reviewed) |
| 10 | D48 poll rule in focus.spec.ts (AC7) | pass (read) |

All ACs 1-7 are covered; none uncovered.

## Commands
`npm run typecheck && npm run lint && npm test --silent`: clean; vitest 108 files, 1796 tests pass.
`npm run e2e:chromium`: 172 passed.
`npm run e2e:firefox`: 171 passed, 1 failed locally: `e2e/clipboard.spec.ts:125` (T15a AC3), "page.goto: Target page, context or browser has been closed" (browser closed mid-test, reproduced 2 of 2 on rerun of that file; 6 other clipboard tests pass). That spec and its code path are untouched by T28 (only type changes in clipboard/commands.ts), so I treat it as a sandbox Firefox crash; CI is the gate (see below).

## Mutations (each reverted; `git status` clean afterwards)
1. Comment out `active.blur()` in Viewport.tsx: focus.spec "AC2 focused toolbar button" fails in Chromium and Firefox; the Viewport unit test fails. FAIL as required.
2. Remove `|| s.mode.kind !== 'idle'` in drawBox.ts: "leaves Esc alone during a paste preview" fails.
3. Route orbit to pan (pointer.ts orbit branch calls `c.pan`): paste-preview.spec AC5 fails in both browsers (R1 check).

## Handoff notes
Accurate and followable. The surface-list and width-field e2e cases pass even without the blur (browser drops focus itself), as the developer said; only the toolbar-button case proves the rule.

## CI
Run https://github.com/jwiens-agent/solid/actions/runs/48706606832 on head 3e08179 (developer 62bb903 plus this report): job `ci` completed, success (6m0s), including Firefox e2e, so the local clipboard AC3 Firefox failure was a sandbox crash. The commit adding this line was checked by its own CI run (see card summary).
