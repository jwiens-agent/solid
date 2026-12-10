# T13 Surface drag and nudge: test handoff

Branch `feat/t13-surface-drag`. Spec: `docs/PLAN.md` T13 (Rev 4).

## Setup
```
cd <worktree> && export TMPDIR=$HOME/tmp && mkdir -p $TMPDIR && npm ci
npx playwright install chromium firefox   # if browsers are missing
```

## Full suites
- `npm test` — expect every file and test to pass (no failures, none skipped).
- `npm run typecheck && npm run lint` — expect no output errors.
- `npm run e2e:chromium` and `npm run e2e:firefox` — expect all to pass.
  If port 4173 is taken, run with a copy of `playwright.config.ts` using another port.

## Round 1 fix cases (architect's changes 1–3, 6)
11. **M1** `src/features/nudge/commands.test.ts` "a partner set moves once per run": rooms A, P, Q with A.east, P.west and Q.west on one plane. (a) P.west + Q.west selected, `nudge.right`: the plane moves one step (A.width 3.5, P and Q x 3.5, width 4.5), no violations, one undo step. (b) Same selection, bare `surface.push`: same result. (c) A.east + P.west selected: one move in A.east's direction (A.width 4.5, P and Q x 4.5, width 3.5).
12. **m1** `src/canvas/sceneSync.test.tsx` "surface drag preview hides the stored room": while dragging A's east wall `hiddenRooms()` is `['A']`; after Esc and after release it is `[]`.
13. **m2** `src/canvas/tools/select.test.ts` "Esc after the tool switched to drawBox mid-drag": drag, `room.drawBox`, Esc: preview gone, release pushes nothing, no history step. Draw box's own Esc still cancels afterwards.
14. **m5** `src/canvas/pointer.test.ts` "after the active tool changes": in the second press `first` gets no extra `pointerUp` and no `click`.

## Cases (all in `e2e/edit-surface.spec.ts` unless noted)
1. **AC1** Select the south wall of a 4x3 room, drag it 2.4 grid steps outward. While the button is down `__solid.dragPreview()` is non-null with distance 2 steps and the room is unchanged. After release depth = 3 + 2 steps, `__solid.log()` has exactly one `surface.push`, Ctrl+Z restores depth 3 and y 0.
2. **AC2** Select the south wall, ArrowRight: depth +1 step. Shift+ArrowLeft: depth = exactly 1 grid step (clamped).
3. **AC3** Tall room A (height 9) with low room B next to it, view from the east. Drag A's east wall about 2.4 steps. The wall lands on a grid line, B.x equals A's width, B.width = 8 - A.width, `surfaces().violations` is empty and the two walls are each other's partners with the same x.
4. **AC4** Click a wall, `s r`, ArrowUp: room y +1 step. Shift+ArrowRight: x +10 steps. Size unchanged.
5. **AC5** `grid.toggleSnap`, then drag 1.5 steps: depth change is not a whole number of steps.
6. **AC6** Press, drag, Esc while the button is down: preview null, selection kept, release changes nothing, no `surface.push`, one Ctrl+Z removes the last drawn room (so no drag step exists).
7. **AC7** `src/canvas/pointer.test.ts` "press ownership: moves": switching the active tool mid-press sends moves, up and click to the owner only; moves with no button go to the active tool.
8. **AC8** Wall selected, Shift-click empty space keeps it; plain click empty space clears it (e2e, plus `src/canvas/tools/select.test.ts`).
9. **AC9** `s r` on A, Shift-click B's south wall: ArrowRight moves A one step east, B unchanged, one Ctrl+Z restores. Press+drag on A's south face (not itself selected) changes nothing. Unit: `select.test.ts` "mixed selections", `src/features/nudge/commands.test.ts`.
10. **AC10** `src/canvas/picking.test.ts` "one ray host": the same ray from the one host for picking and draw box; a ray through a roof edge gives the top face in both, in either model order. T11/T12 tests pass, changed only where they bind the host (`drawBox.test.ts`, `picking.test.ts`).

## Edge cases
- Dragging back to the start pushes nothing (no history step).
- Negative `surface.push` distance below one grid step clamps; bad args give `bad-args`, unknown room `disabled`.
- `surface.push` with no args and only rooms selected is disabled.
- Two selected partner walls nudge once (no double move); this also holds for a partner set of three or more walls, in the direction of the first selected one.

## Note on test edits
The nudge defaults bind ArrowUp/ArrowLeft globally, so test-only commands in `src/keyboard/dispatcher.test.ts`, `t8.tester.test.ts` and `ShortcutManager.test.tsx` now use F9/F8 instead (they only needed some key).
