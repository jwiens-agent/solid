# T14 Inspector: test report

Branch `feat/t14-inspector`, PR #32, developer head 0c11171. Tester file added: `e2e/inspector.tester.spec.ts`.

Browsers (Playwright 1.65.2): Chromium 159.0.8154.6 (headless shell), Firefox 159.0 (headed under xvfb).

CI: job `ci` passed (6m27s) on head b148c5f (developer 0c11171 plus the tester commit): https://github.com/jwiens-agent/solid/actions/runs/48574239536. This report was added in a later docs-only commit, whose own `ci` run is named in the card verdict.

## Cases

| # | Case | AC | Result |
|---|------|----|--------|
| 1 | Type override survives push, new neighbour, undo/redo; Reset and its undo (dev `inspector.spec.ts`) | 1 | pass, both browsers |
| 2 | `9' 6"` then `u t` shows 2.896 m; `3 m`; undo steps (dev) | 2 | pass, both |
| 3 | `abc` shows error, no step (dev) | 3 | pass, both |
| 4 | Keyboard nudges reflected in Inspector (dev) | 4 | pass, both |
| 5 | Commands focus the right field via UiPort spy; one undo step; bad-args (dev unit `inspector.test.ts`) | 5 | pass |
| 6 | A/B/C boundary, partner B · West wall partial, overlap area equals `__solid.surfaces()`, bottoms/top (dev) | 6 | pass, both |
| 7 | Partner row click selects B west, which lists "A · East wall" (tester) | 6 | pass, both |
| 8 | Move B away (ArrowRight) shows Outdoors; Ctrl+Z restores overlap exactly; Ctrl+Y (dev) | 7 | pass, both |
| 9 | North wall ArrowUp grows A's east overlap by one grid step x height (checked against `__solid.surfaces()`); base +1 step makes bottom Outdoors, undo gives Ground; `violations` empty after every step (tester) | 7 | pass, both |
| 10 | Override east wall to External wall: boundary and partner unchanged, note shown, Geometry collapsed by default then 4 distinct vertices (tester) | 8 | pass, both |
| 11 | Boundary/normal/overlap formatting IP and SI, six-row Surfaces table order (dev `format.test.ts`, `Inspector.test.tsx`) | 9 | pass |
| 12 | "1 room, 1 surface selected" and "2 surfaces selected", no fields (dev unit and e2e) | 10 | pass |

## Commands and results

From `/Users/jwiens/hermes-workspace/repos/solid` worktree, `TMPDIR=$HOME/tmp`:

- `npm run typecheck`, `npm run lint`: clean.
- `npx vitest run`: first full run under load had 11 timeouts (ESLint-based rule tests, 5 s) and one 50 ms timing test in `src/model/invariants.test.ts`; those 6 files rerun alone pass (86 tests, then invariants 18/18). None touch T14 code.
- `npm run e2e:chromium -- --workers=2`: 149 passed, 1 failed: `clipboard.spec.ts` AC3 (T15a) timed out waiting for the viewport after reload. Passes alone and with `--repeat-each=3`.
- `npm run e2e:firefox -- --workers=2`: 143 passed, 1 failed: the same clipboard AC3 load-timeout. Passes alone in Firefox together with all inspector specs (17 passed).
- `e2e/inspector.spec.ts` and `e2e/inspector.tester.spec.ts`: all pass in both browsers.

## Acceptance criteria coverage

AC1-AC10 each have at least one test. The developer's own e2e did not cover the second half of AC7 (push and base elevation) or AC8 (override note, Geometry disclosure) or the reverse partner link in AC6; the tester spec adds them. Not covered as written: the plan's `e2e/inspector-surfaces.spec.ts` and `e2e/fixtures/partial-and-stacked.solid.json` do not exist (the developer put rev 2 tests in `inspector.spec.ts` with an inline fixture). The behaviour is covered, so I don't count it a gap.

## Handoff notes

- Handoff followed without problems. Port 4173 was free.
- AC7 base-elevation undo: after Enter the cursor stays in the text field, so Ctrl+Z goes to the field, not the app, until Escape. My test presses Escape first. The handoff's `Esc` guidance covers this.
- Sandbox note: /tmp was full (512 MB tmpfs), which broke Xvfb for one Firefox run until I cleared the Playwright transform cache; unrelated to the code.
- Owner guide claim (width/depth edits keep the south-west corner fixed) was flagged unchecked by the developer. I did not verify it with a test; it is not an acceptance criterion.
