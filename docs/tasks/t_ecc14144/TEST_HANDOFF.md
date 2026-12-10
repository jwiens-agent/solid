# T14 Inspector: test handoff

Branch `feat/t14-inspector`. Run every command from `/Users/jwiens/hermes-workspace/repos/solid` (or the worktree of the branch).

## Setup

```
export TMPDIR=$HOME/tmp
npm ci --no-audit --no-fund
```

## Full suite

```
npm run typecheck
npm run lint
npm test                 # every unit test must pass, none skipped
npm run e2e:chromium     # every spec must pass
npm run e2e:firefox      # same; wraps itself in xvfb-run on Linux without a display
```

If port 4173 is busy, stop the other preview server first (the config refuses to reuse one). If Chromium crashes with several workers in a small sandbox, add `--workers=1`.

New test files: `src/features/room/inspector.test.ts` (commands), `src/ui/Inspector.test.tsx` (component), `src/ui/inspector/format.test.ts` (text formats), `e2e/inspector.spec.ts` (AC 1-4, 6, 7 and D38 in both browsers).

## Test cases (e2e/inspector.spec.ts unless noted)

| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| 1 | Type override survives edits | Select A's east wall, choose "Roof"; `surface.push`; draw a neighbour; Ctrl+Z x2, Ctrl+Z, Ctrl+Y | Override `{east: roof}` stays after push and new room and after two undos; the third undo removes it; redo restores it | 1 |
| 2 | Reset | Click "Reset to automatic"; then Ctrl+Z | Select shows "Automatic (External wall)"; undo brings the override back | 1 |
| 3 | Units | Select room A, type `9' 6"` in Height, Enter; Esc; `u` `t` | Height 2.8956 m; field then reads `2.896 m`; typing `3 m` gives 3.0; two undos reach 3.0 start; unit switch was no step | 2 |
| 4 | Invalid entry | Type `abc` in Height, Enter | Red message under the field; height unchanged; no `room.setHeight` in the command log | 3 |
| 5 | Nudges | Select room, ArrowUp; select north wall, ArrowUp | Inspector depth shows `10' 10 1/8"` after the wall push | 4 |
| 6 | Geometry | Fixture A, B (shifted 1 m north, east of A), C on top of A. Select A east | "Surface (faces another room)"; partner "B · West wall", "partial", `6' 6 3/4" × 9' 10 1/8" · 64.58 ft²`; area equals `__solid.surfaces()`; geometry disclosure shows `+x, east` and 4 vertices; partner click selects B west | 6 |
| 7 | Boundaries | A bottom, C bottom, C top | "Ground"; "Surface" with partner "A · Top"; "Outdoors" | 6 |
| 8 | Move away | Select room B (`s` `r`), ArrowRight, select A east; Ctrl+Z; Ctrl+Y; type width `6` | "Outdoors"; "Surface" after undo; "Outdoors" after redo; width 1.8288 m | 7 |
| 9 | Several items | Select two surfaces | "2 surfaces selected", no fields | D38 |
| 10 | Commands (unit) | `room.setName/setBaseElevation/setHeight/setSize`, `surface.setType/resetType` with args | One undo step each; bad args give `bad-args`; no-arg run focuses `room.name`, `room.base`, `room.height`, `room.width`, `surface.type`, `surface.reset` via a UiPort spy; disabled unless exactly one item (surface for the surface commands) is selected | 5 |

## Edge cases to try by hand

- Empty name: message "Enter a name.", no step.
- Height `0` or `-2`: message, no step.
- Escape in a field drops the typed draft.
- Selecting a room shows its six-row Surfaces table; clicking a face name selects that surface.
- Override a shared wall to "External wall": the note "The boundary condition comes from the geometry, not from the type." appears and the boundary stays "Surface".
