# T13 Surface drag and nudge: test report

PR #28, branch `feat/t13-surface-drag`, developer head 18a58f8.

## Tester files
- `src/features/nudge/t13.tester.test.ts` (8 unit cases)
- `e2e/edit-surface.tester.spec.ts` (5 e2e cases)

## Cases
| # | Case | Result |
|---|------|--------|
| U1 | Room nudge, all four directions, small and large; size unchanged | pass |
| U2 | Surface nudge: north wall Up pushes out, Down pulls in; top Up raises | pass |
| U3 | Pull-in clamps at one grid step (3 x Shift+Left on a 6 m wall) | pass |
| U4 | Mixed selection (room A + B east wall): only A moves, one undo | pass |
| U5 | Two selected surfaces nudge together, one undo | pass |
| U6 | `surface.push` with args: out, in, undo one step | pass |
| U7 | `surface.push` bad args = not run; unknown room = `disabled` | pass |
| U8 | `surface.push` without args pushes selected surfaces, ignores rooms | pass |
| E1 | Drag south wall out and back to start: no push; real drag snaps to whole steps, one push, one undo (AC1, AC5-adjacent) | pass (chromium) |
| E2 | Esc mid-drag: preview null, no push, selection kept (AC6) | pass (chromium) |
| E3 | ArrowRight pushes wall; `s r` + Shift+ArrowDown moves room 10 steps (AC2, AC4) | pass (chromium) |
| E4 | Shift-click empty keeps selection, plain click clears; press-drag on unselected face of B changes nothing (AC8, AC9) | pass (chromium) |
| E5 | Room A selected + Shift-click B wall: ArrowRight moves only A, one undo (AC9) | pass (chromium) |

AC7 and AC10 are covered by the developer's unit tests (`pointer.test.ts` "press ownership: moves", `picking.test.ts` "one ray host"). They ran in the full suite and passed; I added none of my own for them.

## Commands and results
- `npm test` : 94 files, 1621 tests passed (1613 + my 8).
- `npm run typecheck`, `npm run lint`: clean. `prettier --check` on my files: clean.
- `npm run e2e:chromium`: 127 passed (122 + my 5).
- `npm run e2e:firefox`: could NOT run in my sandbox. Firefox fails to launch (`CanCreateUserNamespace() clone() failure: EPERM`, `cannot open display`, even with a manual Xvfb). This is a sandbox limit, not a code failure. Firefox is covered by the CI run on the final head.

## Acceptance criteria coverage
AC1 to AC10 are all covered (developer e2e/unit plus my cases above). No uncovered criterion.

## Handoff notes
- Handoff steps were clear and reproducible. The Firefox command needs a working display and user namespaces; that does not hold in a restricted container.
- Scope: the diff also touches `src/canvas/sceneSync.ts`, `src/testing/hook.ts` and `src/features/surface/pushSelected.ts`, which are not in T13's Files list. They look like needed support for the drag preview, the `dragPreview()` hook and shared push logic. Informational only.
- The developer edited `src/keyboard/t8.tester.test.ts` (ArrowUp to F9), an existing tester file. It is explained in the handoff and harmless.
- The developer's own TMPDIR scratch leftovers are not in the repo.

## CI
Exact-head `ci` for developer head 59a2431: https://github.com/jwiens-agent/solid/actions/runs/48487836049 (passed). The run for the final head of fix round 1 is linked in the card summary; it must complete successfully before this passes.

## Browser versions
Playwright 1.65.2. Chromium 159.0.8154.6 and Firefox 159.0 (the builds Playwright pins; Firefox 159.0 headed under xvfb). In fix round 1 the developer ran both e2e projects locally: 137 passed each. The tester's sandbox could not launch Firefox (see above), so Firefox there is covered by CI.

## Fix round 1 (developer head 188a8e4)
Added `src/features/nudge/t13.round1.tester.test.ts` (5 cases, different room layout and selection order from the developer's):
| # | Case | Result |
|---|------|--------|
| R1 | `partnerSet` of B.west holds A.east, B.west, C.west, starting with B.west | pass |
| R2 | C.west + B.west, `nudge.right`: plane moves one step (out = west), one undo step | pass |
| R3 | B.west + C.west, `nudge.left` (pull in): one step east, one undo step | pass |
| R4 | B.west, A.east, C.west with bare `surface.push`: one move in B.west's direction, one undo step | pass |
| R5 | A.east + C.west, `nudge.right`: one move east | pass |

Developer round 1 cases verified present and passing in the full suite: m1 (`sceneSync.test.tsx` hides stored room), m2 (`select.test.ts` Esc after drawBox switch), m5 (`pointer.test.ts` `first` gets no extra pointerUp or click), M1 three-room tests (`commands.test.ts`). Root README.md has no diff against main. PR body has the "Outside the Files list" section. OWNER_GUIDE says `b`, no test counts, Firefox CI-only.

Commands (TMPDIR=$HOME/tmp): `npm run typecheck`, `npm run lint` (eslint + prettier) clean; `npx vitest run`: 99 files, 1666 tests passed; `npm run check:keymap` OK. e2e not rerun in my sandbox (Firefox cannot launch there); both browsers are covered by CI on the final head.
Handoff note: in the round 1 handoff, nudge.right means push out (a west face moves west); the case wording "moves one step" does not say direction. Not wrong, only unspecific.
