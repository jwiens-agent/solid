# T7 test handoff: model edit and site operations

Branch `wt/t_a3273d8d`. Only `src/model/` and these docs changed.

## Setup
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_a3273d8d
npm ci
```

## Run
```
npx vitest run src/model/ops.test.ts src/model/ops.surfaces.test.ts src/model/site.test.ts
npx vitest run
npm run lint && npm run typecheck
```
Expected: the three T7 files pass with no failures; the full suite passes. Note: if `/tmp` is full, `src/core/commands.test.ts` or `t2.tester.test.ts` can fail with `ENOENT /tmp/.../client/...` while loading `registerAll`. That is an environment fault that also happens on main; free `/tmp` and rerun.

## Cases (acceptance criterion in brackets)
1. Push: each of the six faces grows by 1 for +1 and shrinks for -1 on a 4x3x3 room (AC1, `ops.test.ts` "pushFace: one room").
2. Shared wall: F1 `pushFace(A,east,+1)` moves B:west; three rooms in a row move together; override to internal with no partner moves alone; override to external with partner still moves the partner (AC2, AC7).
3. Clamp: pulling a face past the opposite one leaves exactly one grid step (also on a 0.3048 grid, and for shared moves; AC3).
4. Snapping: `snapValue(1.4,1,true)=1`, `snapValue(1.37,1,false)=1.37`; `snapPushDistance` lands on absolute grid coordinates (AC4).
5. `duplicateRooms`: new ids, `"<name> copy"`, overrides kept, x/y/z offset (z shifts base), zero offset gives identical numbers (AC5). `moveRooms` changes x and y only.
6. No-op returns the same model object; frozen inputs; changes return a new `rooms` array (AC6).
7. Scripted surfaces: F1 move B, P1 push north (overlap 1-4, area 9, both sides), R3 delete B, F1 duplicate B, ST1 base changes (AC7, `ops.surfaces.test.ts`).
8. 200 seeded sequences x 20 ops from R3 and from ST1; `checkSurfaceInvariants` returns `[]` after each op; memoised surfaces equal a fresh derivation (AC8). A failure prints the start, seed and the operation list.
9. The same sequences run through a test registry as undo steps; after every undo and redo the derived surfaces equal the recorded ones (AC9).
10. `normalizeNorthAngle(-30)=330`, `(360)=0`, `(400)=40`; `validateSite` accepts nulls and range ends, rejects latitude 90.5, longitude -181, time zone 14.5, elevation 8900, a non-string name, a 101-character name, NaN, each naming field and range (AC10, `site.test.ts`).

## Edge cases
Bad arguments (NaN distance, zero grid, unknown face or room, `"constructor"` as an id, inherited properties) throw RangeError and change nothing. 1000 nudges of 0.3048 m out and back leave exact numbers.

## Mutation check (optional)
Remove the partner loop in `pushFace`, the clamp line, the `changed ?` check in `replaceRooms`, the `round6` in `moveRooms`, the duplicate-id check or the override copy in `duplicateRooms`: at least one test fails for each.
