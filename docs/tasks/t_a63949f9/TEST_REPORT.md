# T6 test report (tester, card t_a63949f9, PR #13)

Developer head 5b2bcb1. I added `src/model/t6.tester.test.ts` (independent of the developer's `box()` fixtures: rooms built with `createRoom`, expectations typed from PLAN §3.13) and this report. No application code changed.

## Commands
```
export TMPDIR=$HOME/vt-tmp
npx vitest run --project app src/model/t6.tester.test.ts   # all pass
npm test                                                   # 26 files, all passed, 0 failures
npx tsc -b ; npm run lint ; npm run build                  # clean
```

## Cases (all PASS)
| Handoff # | Tester test(s) | Result |
| --- | --- | --- |
| 1, 11 | vertex table for all 6 faces (room 1,2,3,5, base .5), Newell == normal, points away from centre; S1 types/boundaries, south wall = I/O example | pass |
| 2 | F1 exact reversed overlaps, internal, `surface`, area 9, full | pass |
| 3 | P1, P2 partial in plan/height, B:bottom outdoors | pass |
| 4 | C1 corner only: no partners, external/outdoors | pass |
| 5 | C2: 0.4 mm none, 1 mm area 0.003, 0.5 mm none | pass |
| 6 | C3: 1 cm gap none; same-facing coplanar none | pass |
| 7 | R3, T2 (partner order R1 then R2, 9 m2 each, full flags) | pass |
| 8 | ST1 (exact overlaps), ST2 (exact overlaps), ST3, ST4 gap/raised/below grade; extra: below-grade stack | pass |
| 9 | override wins, flagged, boundary/partners unchanged, survives resize, clears; invalid value and inherited key ignored | pass |
| 10 | parse each form, round-trip every 1/16" to 40 ft and mm, bad input messages, formatArea | pass |
| 12 | hand-broken sets: partner removed, overlap not reversed, wrong boundary, flipped normal, wrong area, wrong full, missing surface; each names the surface | pass |
| 13 | memo: same object, northAngle/site share, new rooms array new equal object; frozen output; input unchanged; no Map/Set/typed arrays/class instances; hostile ids (`constructor`, `__proto__`) | pass |
| 14 | 50 rooms: about a few ms, 300 surfaces, invariants empty | pass |
| float | 600-step nudge sequence returns to 4 and stays full partner; createRoom rounding/RangeError | pass |

## Full suite
`npm test`: all files passed, 0 failures. tsc, lint (eslint and prettier) and build clean.

## Acceptance criteria coverage
Criteria 1 to 10 of the T6 section are each covered (1 S1; 2 F1,P1,C1,C3; 3 ST1,ST4; 4 overrides; 5 units; 6 vertex table; 7 all fixtures; 8 invariants; 9 memo; 10 50 rooms). None uncovered.

## Handoff notes
- Handoff was followable. `npm ci` and `TMPDIR` setup were not needed in my sandbox (node_modules present); I did set TMPDIR as advised.
- Handoff says room helper tests live in geometry.test.ts, with no `room.test.ts`; PLAN lists `*.test.ts` for each file. Minor, not a failure.
- Note: a widened room whose east wall moves away keeps its override with `auto` external (my first expectation was wrong, not the code).

## CI
See final section appended after the PR checks run.
