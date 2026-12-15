# T31 test handoff

Branch `feat/t31-surface-names` (worktree branch `wt/t_b2db7b04`). Spec: PLAN P2-§6 T31, D55, Q23, Q29.

## Setup (in a fresh copy under $HOME, never /tmp)
```
git clone --branch <branch> <repo> ~/scratch/<id>/solid && cd ~/scratch/<id>/solid
npm ci
```

## Commands
- Unit, full: `npm test --silent` — all files pass, 0 failures (count not pinned).
- `npm run typecheck`, `npx eslint src e2e`, `npm run build` — clean.
- e2e, Chromium, per file: `npx playwright test e2e/<file>.spec.ts --project=chromium --workers=1`. Run `names`, `helpers`, `inspector`, `inspector.tester`, `shared-shortcuts`, `paste-preview`, `clipboard`, `draw`, `edit-surface`, `file`, `view`, `perf`. Firefox: exact-head CI.

## Cases
| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| 1 | `src/model/names.test.ts` "surfaceName" | `surfaceName(room, face, type)` | bottom → Floor 1; top → Roof 1 (roof) / Ceiling 1 (ceiling); south, east, north, west → Wall 1, 2, 3, 4; retyping changes only the word; no geometry argument | 1 |
| 2 | same file, property test | 200 seeded random nudges, resizes, retypes, undo, redo on two rooms | numbers of all 12 surfaces equal the start every time; at least 50 edits really changed the model | 1 |
| 3 | same file "no compass names", `src/ui/Inspector.test.tsx` "no compass names" | source scan of `src/ui/**`, `src/features/**` string literals; Inspector rendered for room panel and every face of both rooms with partners | no match for `north/south/east/west` + wall/face/surface, no `(west)` style label; Inspector text has no `\b(north\|south\|east\|west)\b` | 2 |
| 4 | e2e `names.spec.ts` test 1, 2 | lone room 4×3×3 | rows Floor 1, Roof 1, Wall 3, Wall 1, Wall 2, Wall 4; surface headings use the generic name | 3 |
| 5 | `names.spec.ts` test 3 | room B stacked on A | A's top row reads Ceiling 1; retype top to roof → Roof 1; undo → Ceiling 1 | 3 |
| 6 | `names.spec.ts` test 4 | nudge right, setSize, retype east wall, undo | row names equal after each step | 3 |
| 7 | `names.spec.ts` test 5 | A east partner B west | partner row "B · Wall 4"; reverse "A · Wall 2" | 3 |
| 8 | `names.spec.ts` test 6 | open `e2e/fixtures/rooms-50.solid.json`, `file.save`, no edits | saved JSON deep-equals the fixture; 300 surface ids all `room:face` | 4 |
| 9 | Q23 | open command palette in paste preview | "Paste side left (−x)", "right (+x)", "back (+y)", "front (−y)" | Q23 |

## Mutation checks to record (tester)
1. Put "North wall" back as a label in `RoomPanel.tsx` → `names.test.ts` source check or `Inspector.test.tsx` no-compass test fails.
2. Make `ORDINAL.south = 3`, `north = 1` (or Wall 1 = north) → `names.test.ts` fails.
3. Make the top's word ignore the effective type → `names.test.ts` and `names.spec.ts` fail.

## Edited existing specs
- `e2e/helpers.spec.ts`: the `surfaceLabel` test now expects only the D55 name (compass label and "Top" rejected). Why: build step 4 tightens the helper.
- `e2e/inspector.spec.ts` line ~271: `'+x, east'` → `'+x'` (geometry normal text lost its compass word). Why: AC2.
- `src/ui/Inspector.test.tsx`, `src/ui/inspector/format.test.ts`: row labels, partner name and normal text updated to the generic names; one describe added. No unrelated assertion changed.
- Not edited: T30-owned files. A grep found none of them asserting a compass label.

## Edge cases
- Partner of a top (floor above a room): "Room · Ceiling 1", or "Roof 1" if the owner retyped it.
- File with all rooms stacked: all lower tops read Ceiling 1.
