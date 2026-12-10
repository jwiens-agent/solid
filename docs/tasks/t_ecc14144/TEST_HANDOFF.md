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
| 1 | Type override survives edits | Select A's east wall, choose "Internal wall"; `surface.push` east by 0.3048; draw a neighbour at x 4.3048 touching the pushed wall; Ctrl+Z x2, Ctrl+Z, Ctrl+Y x3 | Override `{east: internalWall}` stays after push and neighbour; with the neighbour the Type text reads "Type overridden (automatic: Internal wall)" (was "External wall"); after 2 undos it reads "automatic: External wall" again; the third undo removes the override; three redos restore it | 1 |
| 2 | Reset | Click "Reset to automatic"; then Ctrl+Z | "Type is automatic" and the menu shows "Automatic (Internal wall)"; undo brings the override back | 1 |
| 2a | Draft kept on a canvas click (M1, e2e) | Click Height of A, Ctrl+A, type `5`, then click D's south wall on the canvas; press `s` `r`; Ctrl+Z; Ctrl+Y | A's height becomes 1.524 m (5 ft) as one undo step; D's wall is selected; `s r` selects room D (keys reach the app); one Ctrl+Z restores 3 m | 1 (round 1) |
| 2b | Clamp (unit, `src/features/room/inspector.test.ts`) | `room.setHeight` 0.01 ft on a 1 ft grid | Height is 1 ft (0.3048 m) | m1 |
| 2c | Field commits (unit, `src/ui/Inspector.test.tsx`) | Press outside a focused field; press inside; invalid draft then press; unmount with a draft | One step on an outside press; none inside; none and draft dropped for an invalid one; commit on unmount goes to the room shown | M1 |
| 3 | Units | Select room A, type `9' 6"` in Height, Enter; Esc; `u` `t` | Height 2.8956 m; field then reads `2.896 m`; typing `3 m` gives 3.0; two undos reach 3.0 start; unit switch was no step | 2 |
| 4 | Invalid entry | Type `abc` in Height, Enter | Red message under the field; height unchanged; no `room.setHeight` in the command log | 3 |
| 5 | Nudges | Select room, ArrowUp; select north wall, ArrowUp | Inspector depth shows `10' 10 1/8"` after the wall push | 4 |
| 6 | Geometry | Fixture A, B (shifted 1 m north, east of A), C on top of A. Select A east | "Surface (faces another room)"; partner "B · West wall", "partial", `6' 6 3/4" × 9' 10 1/8" · 64.58 ft²`; area equals `__solid.surfaces()`; geometry disclosure shows `+x, east` and 4 vertices; partner click selects B west | 6 |
| 6a | Vertices (`e2e/inspector.tester.spec.ts`) | Override A east to External wall; open Geometry | The four vertices equal `__solid.surfaces()` A:east `vertices`, in the same order, written in feet and inches; a reversed list fails | 8 |
| 6b | Overlap after ArrowUp (tester spec) | Select A north, ArrowUp; select A east | Overlap text is exactly `7' 6 3/4" × 9' 10 1/8" · 74.43 ft²` | 7 |
| 6c | Surfaces table (unit) | Select room A | Six rows: Bottom/Floor/Ground/0, Top/Roof/Outdoors/0, North wall/External wall/Outdoors/0, South wall/External wall/Outdoors/0, East wall/Internal wall/Surface/1, West wall/External wall/Outdoors/0 | 9 |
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
