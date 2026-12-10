# T15b test handoff

## Setup (from /Users/jwiens/hermes-workspace/repos/solid, on branch feat/t15b-paste-previews)
```
npm ci
npm run typecheck && npm run lint && npm test
npm run build
npm run e2e:chromium -- e2e/paste-preview.spec.ts e2e/shared-shortcuts.spec.ts e2e/clipboard.spec.ts
npm run e2e:firefox -- e2e/paste-preview.spec.ts e2e/shared-shortcuts.spec.ts e2e/clipboard.spec.ts
```
Expected: typecheck, lint clean; every vitest file passes (last local run: all files green);
e2e specs above green in both browsers. Run the full `npm run e2e:chromium` and `npm run e2e:firefox`
for regressions (known flakes outside this task: Firefox `smoke.spec.ts:6`, `draw.spec.ts:464`).

## Cases (acceptance criteria of PLAN T15b)
| AC | Where | What to see |
|---|---|---|
| 1 | paste-preview AC1 | copy a room, `Ctrl+Shift+V`, move the mouse over two grid points: `__solid.ghost()` follows the snapped cursor, model unchanged; a click places the copy with its SW corner on the clicked point, same base, one undo step |
| 2 | AC2 | Esc during the preview: model, selection and undo history unchanged, mode `idle` |
| 3 | AC3 | `p a`: ghost right; ArrowUp back; PageUp above; PageDown below; Tab/Shift+Tab cycle; Enter places; shared walls have boundary `surface` and effective type `internalWall` |
| 4 | AC4 | plain click confirms adjacent; Esc cancels |
| 5 | AC5 | ArrowLeft moves the ghost, no nudge; `Ctrl+Z` and toolbar Undo say "Finish or cancel the paste first"; pan/orbit/view still work |
| 6 | shared-shortcuts AC6 | rebind `paste.side.next` to Space, Save: Space cycles, Tab does not; ArrowLeft shared marker (no conflict); Enter on `paste.cancel` is a conflict, Save disabled |
| 7 | AC7 | toolbar buttons start the previews; Enter after a button click places once |
| 8 | `src/clipboard/strategies/strategies.test.ts` | offsets for all sides, snap on/off, options place at once, no pointer position |
| 9 | shared-shortcuts AC9 | PageUp on `nudge.up` and `paste.side.above`: each runs only in its context, also after reload; PageUp on `nudge.down` too is a conflict |
| 10 | paste-preview AC10 | `Ctrl+Shift+V` during a wall drag: drag preview gone, no `surface.push`, `ghost()` not null; Esc restores |
| 11 | `src/canvas/pointer.preview.test.ts` | one `cancel()`, no up/click, camera gesture continues, waiting draw box cancelled |

## Follow-ups from the T15a ACCEPT comment
D1 bounds check (format.test), D2 options refusal (pipeline.test), m3 removeSelected keeps surviving
selection, n1 (commands.test), m2/m4/m5 (e2e/clipboard.spec.ts), T15a OWNER_GUIDE step 1 fixed.
TEST_REPORT should list browser versions and link the exact-head CI run.

## Edge cases
- Esc with no preview and a drawing box still cancels the box (drawBox.ts guard only yields to a preview).
- Without any pointer movement, at-cursor ghost starts on the originals.
