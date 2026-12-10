# T14 Inspector: test report

Branch `feat/t14-inspector`, PR #32, developer head 0c11171. Tester file added: `e2e/inspector.tester.spec.ts`.

Browsers (Playwright 1.65.2): Chromium 159.0.8154.6 (headless shell), Firefox 159.0 (headed under xvfb).

CI: job `ci` passed (6m27s) on head b148c5f (developer 0c11171 plus the tester commit): https://github.com/jwiens-agent/solid/actions/runs/48574239536. This report was added in a later docs-only commit, whose own `ci` run is named in the card verdict.

## Cases

| # | Case | AC | Result |
|---|------|----|--------|
| 1 | Internal wall override survives push, a neighbour that touches the pushed wall, and undo/redo; automatic text changes to "Internal wall" while the override stays; Reset and its undo (dev `inspector.spec.ts`, round 1) | 1 | pass, both browsers |
| 2 | `9' 6"` then `u t` shows 2.896 m; `3 m`; undo steps (dev) | 2 | pass, both |
| 3 | `abc` shows error, no step (dev) | 3 | pass, both |
| 4 | Keyboard nudges reflected in Inspector (dev) | 4 | pass, both |
| 5 | Commands focus the right field via UiPort spy; one undo step; bad-args (dev unit `inspector.test.ts`) | 5 | pass |
| 6 | A/B/C boundary, partner B · West wall partial, overlap area equals `__solid.surfaces()`, bottoms/top (dev) | 6 | pass, both |
| 7 | Partner row click selects B west, which lists "A · East wall" (tester) | 6 | pass, both |
| 8 | Move B away (ArrowRight) shows Outdoors; Ctrl+Z restores overlap exactly; Ctrl+Y (dev) | 7 | pass, both |
| 9 | North wall ArrowUp grows A's east overlap by one grid step x height (checked against `__solid.surfaces()`) and the Inspector shows exactly `7' 6 3/4" × 9' 10 1/8" · 74.43 ft²`; base +1 step makes bottom Outdoors, undo gives Ground; `violations` empty after every step (tester) | 7 | pass, both |
| 10 | Override east wall to External wall: boundary and partner unchanged, note shown, Geometry collapsed by default; its four vertices equal `__solid.surfaces()` A:east `vertices` in the same order, written in feet and inches (tester, round 1) | 8 | pass, both |
| 11 | Boundary/normal/overlap formatting IP and SI (dev `format.test.ts`); Surfaces table has six rows in order with face, effective type, boundary and partner count checked per row (`Inspector.test.tsx`) | 9 | pass |
| 12 | "1 room, 1 surface selected" and "2 surfaces selected", no fields (dev unit and e2e) | 10 | pass, both |
| 13 | Round 1: a typed height commits as one undo step when a canvas click on another room's wall ends the edit; `s r` then reaches the app (e2e `M1`); component tests for outside press, inside press, invalid draft and unmount | AC2/AC3 (M1) | pass, both; e2e fails without the `Field.tsx` fix |
| 14 | Round 1: Height 0.01 ft on a 1 ft grid gives 1 ft (`src/features/room/inspector.test.ts`) | m1 | pass |

## Commands and results

From `/Users/jwiens/hermes-workspace/repos/solid` worktree, `TMPDIR=$HOME/tmp`:

- `npm run typecheck`, `npm run lint`: clean.
- `npx vitest run`: first full run under load had 11 timeouts (ESLint-based rule tests, 5 s) and one 50 ms timing test in `src/model/invariants.test.ts`; those 6 files rerun alone pass (86 tests, then invariants 18/18). None touch T14 code.
- `npm run e2e:chromium -- --workers=2`: 149 passed, 1 failed: `clipboard.spec.ts` AC3 (T15a) timed out waiting for the viewport after reload. Passes alone and with `--repeat-each=3`.
- `npm run e2e:firefox -- --workers=2`: 143 passed, 1 failed: the same clipboard AC3 load-timeout. Passes alone in Firefox together with all inspector specs (17 passed).
- `e2e/inspector.spec.ts` and `e2e/inspector.tester.spec.ts`: all pass in both browsers.

## Round 1 results (developer, local)

Browsers (Playwright 1.65.2): Chromium 159.0.8154.6, Firefox 159.0 (headed under xvfb). Port 4173 was in use, so the e2e ran with an untracked copy of the config on port 4183 (not committed).

- `tsc -b`, eslint, prettier, `npm run build`, `check:keymap`: clean.
- `npx vitest run`: 103 files, 1712 tests passed.
- e2e, full suite: Chromium 151 passed; Firefox 151 passed.
- The exact-head CI link for this round is in the review comment.

## Acceptance criteria coverage

AC1-AC10 each have at least one test. The developer's own e2e did not cover the second half of AC7 (push and base elevation) or AC8 (override note, Geometry disclosure) or the reverse partner link in AC6; the tester spec adds them. Since round 1, AC1 runs as written (Internal wall override, a neighbour that really touches the wall so the automatic type changes, undo/redo, Reset and its undo), and AC8 compares the vertices with `__solid.surfaces()` in order. Not covered as written: the plan's `e2e/inspector-surfaces.spec.ts` and `e2e/fixtures/partial-and-stacked.solid.json` do not exist (the developer put rev 2 tests in `inspector.spec.ts` with an inline fixture). The behaviour is covered, so I don't count it a gap.

## Handoff notes

- Handoff followed without problems. Port 4173 was free.
- AC7 base-elevation undo: after Enter the cursor stays in the text field, so Ctrl+Z goes to the field, not the app, until Escape. My test presses Escape first. After round 1, a press on the canvas also commits and leaves the field, so clicking away works too.
- Sandbox note: /tmp was full (512 MB tmpfs), which broke Xvfb for one Firefox run until I cleared the Playwright transform cache; unrelated to the code.
- Owner guide claim (width/depth edits keep the south-west corner fixed) was flagged unchecked by the developer. I did not verify it with a test; it is not an acceptance criterion.

## Tester verification, fix round 1 (head 9067c89)

Re-ran independently from the worktree, `TMPDIR=$HOME/tmp`:

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | clean |
| Lint | `npm run lint` | clean |
| Unit/component | `npx vitest run` | 103 files, 1712 tests passed |
| e2e Chromium | `npm run e2e:chromium` | 151 passed |
| e2e Firefox | `npm run e2e:firefox` | 151 passed |

Round-1 items checked against the existing tests: M1 (component tests for unmount and one step on an outside press, plus the real-input e2e), M2 (vertices in order vs `__solid.surfaces()`), m1 (clamp unit test), m2 (AC1 Internal wall override, neighbour, undo/redo, reset), m3 (exact overlap text), m4 (six Surfaces rows). All pass; every acceptance criterion is covered. No new tester test files were needed this round. CI result is in the card summary.
