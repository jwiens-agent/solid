# T36 tester handoff

Branch `feat/t36-part-hover` (worktree branch `wt/t_51031392`). Edited existing specs: none.
Only existing files changed: `src/canvas/sceneSync.ts`, `src/ui/inspector/PartsList.tsx`,
`src/ui/inspector/PartsList.test.tsx`.

## Setup (in a fresh scratch copy under $HOME)
```
git clone <repo> ~/scratch/t36 && cd ~/scratch/t36 && git checkout <branch>
npm ci
npx playwright install chromium
```

## Commands
- Full unit suite: `npm test` (use `-- --maxWorkers=1` if workers get OOM-killed). All pass.
- `npm run typecheck`, `npx eslint src e2e`, `npm run build`: clean.
- e2e Chromium: `npx playwright test e2e/parts-hover.spec.ts e2e/parts.spec.ts e2e/perf.spec.ts --project=chromium`. All pass.
- Firefox and the full suite: exact-head CI.

## Test cases
| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| U1 | `src/canvas/partHighlight.test.tsx` "sets, reads through the probe, and clears" | `setPartHighlight([rect], normal)`, then `null` / `[]` | `getPartHighlight()` and `callProbe('partHighlight')` return the rects, then `null` | 1 |
| U2 | selection change clears | set, `setSelection` another item | `null` | 1 |
| U3 | model change and undo clear; store and history untouched | set; `transact`; set; `edit.undo` | state object identity unchanged by set; `undoDepth` unchanged by set; `null` after edit and after undo | 1 |
| U4 | store change that touches neither keeps it | `initStore({...state})` | still set | 1 |
| U5 | SceneSync overlay | `setPartHighlight([rect,rect], {x:1,y:0,z:0})` | 2 quads, x = 4.005 (5 mm in front of x=4); cleared with the highlight; selection overlay separate | AC |
| U6 | `PartsList.test.tsx` hover | pointerEnter row 0 / row 1, pointerLeave | highlight = `surfaceParts(...).parts[i].rects`, normal = `surface.normal`; cleared on leave; unmount clears | 1 |
| E1 | `e2e/parts-hover.spec.ts` perspective | select A's east wall, hover *Surface* row, hover *Outdoors* row, move off | probe: x=4, y 2.5..3, z 0..3; then y 0..2.5, z 0..3; then `null` | 2 |
| E2 | same in ortho | toggle projection button first | same values | 2 |
| E3 | selection change and undo clear | hover row 0; select C's floor; later nudge B, hover, `edit.undo` | probe `null` each time; rooms JSON unchanged by hover | 1 |
| P | perf | `e2e/perf.spec.ts` | passes | 3 |

## Edge cases to check by hand
- Hover a row while the wall is in the ortho straight-on view; overlay visible in front of the wall.
- A floor (one *Ground* part): hovering highlights the whole floor.
- Overlapping partners: each row highlights its own overlap.
- Real browser: O6 case, screenshots in perspective and ortho, overlay visible over the yellow selection.

## Mutation checks to record
1. Remove the selection clear in `partHighlight.ts` (`selection !== lastSelection`): U2 fails.
2. Use `parts[i + 1]` in `PartsList.hover`: E1 and U6 fail.
3. Write the highlight into the store or history: U3 fails.
