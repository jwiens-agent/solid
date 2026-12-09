# T20 test report

Tester file: `packages/keymap/test/t20.tester.test.ts` (37 tests, written from PLAN T20 acceptance criteria, independent of the developer's gesture.test.ts).

| Case | Result |
|---|---|
| AC1 48-chord round trip, canonical, case-insensitive, modifier order any; rejects '', 'Ctrl', 'Wheel', 'Left+Middle', 'Ctrl+Ctrl+Left', 'Hyper+Left', non-strings; format rejects bad button | pass |
| AC2 buttons 0/1/2 x 16 modifier sets; missing flags false; null for 3, 4, -1, 1.5, NaN, 99 | pass |
| AC3 gestureFor defaults/unbound; set/overrides/reset/reset(); [] unbinds; default-equal drops override; late default applies; reserved Left/Right refused; unknown gestures incl. toString/__proto__/constructor; accepted chords; failed set leaves state; no isReserved => nothing reserved; constructor validation; input/output copying | pass |
| AC4 conflicts: shared chord reported, same gesture twice not, output not aliased | pass |
| AC5 parseGestureOverrides: valid + canonical, rejects non-object/null/array, unknown (incl. inherited) gesture, non-array, non-string, invalid chord, fresh output | pass |
| AC6 check:keymap passes; no `dependencies` in packages/keymap/package.json (grep count 0); no `../../` imports in src; existing keyboard tests pass | pass |

## Commands
- `npx vitest run packages/keymap` : all files pass
- `npm test`, `npm run typecheck`, `npm run lint`: clean
- `TMPDIR=$PWD/.tmpwork npm run check:keymap`: `check:keymap OK (no dependencies)`

## Coverage of criteria
All six criteria covered; none uncovered.

## Handoff notes
- Handoff is accurate. check:keymap needs a TMPDIR with free space if /tmp is full.
- Parse requires the button to be last (`Left+Ctrl` is rejected as "two buttons"); handoff does not state this, behaviour is reasonable.
- The repo has no CI checks for this branch before my push (see verdict for post-push status).
