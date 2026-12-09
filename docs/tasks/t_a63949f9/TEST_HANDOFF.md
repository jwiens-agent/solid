# T6 test handoff: model rooms, surfaces, boundary conditions, partners

Kanban card: t_a63949f9. Branch: `feat/t6-model-surfaces`. Only `src/model/` and `docs/tasks/t_a63949f9/` changed.

## Setup (exactly as typed)

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_a63949f9
npm ci
```

If the sandbox's `/tmp` is full or flaky (random `ENOENT ... /tmp/...` in unrelated test files), run with a private temp dir:

```
mkdir -p $HOME/vt-tmp && export TMPDIR=$HOME/vt-tmp
```

## Run

Full suite (expected: every file passes, 0 failures; the T6 files are `src/model/*.test.ts`):

```
npm test
npx vitest run --project app src/model --reporter=verbose
npx tsc -b && npm run lint && npm run build
```

Expected: no type, lint or format errors, and a successful build. Pass counts are not pinned: the result must be "all passed".

## Test cases

Every case below is automated in `src/model/*.test.ts`. Check that the named test exists and passes, then read it once against the expectation.

| # | What | Input | Expected | Criterion |
| --- | --- | --- | --- | --- |
| 1 | Single room (S1) | `fixtures.S1()` | floor `ground`, 4 walls `externalWall` and roof, all `outdoors`, no partners. South wall vertices (0,0,3) (0,0,0) (4,0,0) (4,0,3) | 1, 6 |
| 2 | Full wall (F1) | A (0,0,4,3), B (4,0,4,3) | A:east and B:west are `internalWall`, `surface`, area 9, `full`; overlaps are the exact reversed points listed in PLAN §3.13 | 2, 7 |
| 3 | Partial in plan and height (P1, P2) | see PLAN §3.13 | overlap area 6, `full` false both sides, both internal. P2: B:bottom `outdoors` | 2, 7 |
| 4 | Corner only (C1) | B (4,3,4,3) | no partners anywhere | 2, 7 |
| 5 | Tolerance (C2) | B y = 2.9996 then 2.999 | 0.4 mm: no partner. 1 mm: partner, area 0.003. Exactly 0.5 mm: no partner | 7 |
| 6 | Gap and same facing (C3) | B x = 4.01; B inside A | 1 cm gap: none. Same-facing coplanar faces: none | 2, 7 |
| 7 | Three in a row (R3) and two partners (T2) | see PLAN | R3: B has two internal walls with one partner each. T2: L:east has partners R1:west then R2:west, 9 m² each | 7 |
| 8 | Stacked (ST1 to ST4) | see PLAN | ST1 ceiling/floor full, area 12. ST2 partial area 4. ST3 U:bottom has two partners. ST4: gap, raised: roof/`outdoors`; below grade: `ground` | 3, 7 |
| 9 | Overrides | `box(..., overrides)` | override wins and `overridden` is true; `boundary` and `partners` unchanged; survives resize; empty overrides bring back auto; invalid value or inherited key ignored | 4 |
| 10 | Units | `src/model/units.test.ts` | all listed forms parse; every 1/16" up to 40 ft and every mm round-trips; bad input gives a message; `formatArea` ft² and m² | 5 |
| 11 | Vertex order | `geometry.test.ts` room (1,2,3,5,base 0.5,height 3) | all six faces equal the PLAN table, Newell normal equals `normal` and points away from the room centre | 6 |
| 12 | Invariants | every fixture; hand-broken sets in `invariants.test.ts` | `[]` for fixtures; each broken set gives a message starting with the surface id | 8 |
| 12b | Geometric partner check (round 1) | `invariants.test.ts` "geometric partner check" | F1 link dropped on both sides gives `A:east: missing partner B:west`; both overlaps shrunk gives "true intersection"; partner rewritten to a non-opposite face gives "not the opposite face"; P1 area changed on both sides gives "true area"; the 50-room check logs its time and stays under 50 ms | 4 |
| 12c | Overrides in the checker (round 1) | `invariants.test.ts` "type overrides in the checker" | `typeOverrides` null, number, string or an inherited key: no throw, `[]`. `{north: 'bogus'}` gives exactly `A:north: invalid type override "bogus"` | 4 |
| 13 | Memo | `deriveSurfaces(m)` twice; `{...m, northAngle}`; `{...m, site}` | same object each time; new `rooms` array gives a new object that deep-equals | 9 |
| 14 | 50 rooms | 5 x 5 x 2 | logs `deriveSurfaces(50 rooms): ~2 ms`; fails only above 50 ms | 10 |

## Edge cases and failure paths to try by hand

- Float drift: 200 nudges of +0.3048 and 200 of -0.3048 (rounded to 1e-6) land on the start value and the pair is still a partner (`float drift` tests).
- `0.1 + 0.2` wide room next to a room at x = 0.3: partner, `full` true.
- Room ids `constructor` and `__proto__`: surfaces still found, `get('constructor')` on a normal model is `undefined`.
- `createRoom` throws `RangeError` for width 0, NaN, or an invalid override type.
- Derived output is frozen: writing to a vertex of `deriveSurfaces(m).all[0]` throws. The input model is never changed.
- `parseLength` never throws: bad input returns `{ ok: false, error }`. `formatLength(NaN)` throws `RangeError`.

## Not covered here

The push, clamp, move and duplicate operations and the random-sequence and undo/redo proofs belong to T7. There is no UI in this task.
