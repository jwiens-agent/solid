# T6: Model: rooms, surfaces, boundary conditions, partners (owner guide)

Kanban card: t_a63949f9

## What changed and why

This adds the pure model code behind the surface rules: no screen yet. From a list of rooms, one function, `deriveSurfaces`, works out every surface of every room. For each surface it gives the four corner points in EnergyPlus order (counterclockwise seen from outside), the outward direction, the area, the type (floor, external wall, internal wall, ceiling or roof), the outside boundary condition (outdoors, ground or surface), and its partner surfaces with the exact overlap region. Nothing derived is stored: it is recomputed from the rooms and remembered per model, so undo, redo and save/open cannot leave it stale. Units (feet and inches, metres, areas) are in too.

## How to run it on the Mac

There is nothing to see in the browser yet. Run the tests:

```
npm ci
npx vitest run --project app src/model --reporter=verbose
```

## Manual checks

1. Run the command above. Expected: all tests in `geometry`, `surfaces`, `invariants` and `units` pass.
2. Find the line `deriveSurfaces(50 rooms): ... ms` in the output (add `--silent=false` if hidden). Expected: about 2 ms.
3. Open `src/model/surfaces.test.ts` and read the `S1`, `F1` and `ST1` blocks. Expected: they match the fixture table in PLAN §3.13 (for example the south wall of a 4 x 3 x 3 room is `(0,0,3) (0,0,0) (4,0,0) (4,0,3)`).
4. Optional: in `src/model/testFixtures.ts` change F1's `box(4, 0, 4, 3, 0, 3, 'B')` to `box(4.01, 0, 4, 3, 0, 3, 'B')`. Expected: the F1 tests fail (a 1 cm gap is not shared). Undo the change.
5. Run `npm run lint && npm run build`. Expected: both succeed.

## Files worth reading, in order

1. `src/model/geometry.ts`: tolerance (0.5 mm), rounding to 1e-6 m, and `rectPolygon`, the one place that knows the vertex order.
2. `src/model/room.ts`: `createRoom`, face bounds and normals, model bounds.
3. `src/model/surfaces.ts`: `deriveSurfaces`, the pair loop that finds partners and overlaps, boundary conditions and types.
4. `src/model/invariants.ts`: `checkSurfaceInvariants`, the self-check used by tests now and by T7 and T18 later.
5. `src/model/units.ts`: length and area formatting and parsing.
6. `src/model/testFixtures.ts` and the `*.test.ts` files: the fixtures from PLAN §3.13 and the checks on them.

## Decisions worth knowing

- A partner needs the faces within 0.5 mm of the same plane and an overlap longer than 0.5 mm in both directions. Comparisons are made after rounding to 1e-6 so float noise cannot flip a result.
- An override with the same value as the automatic type still counts as `overridden` (the user set it; reset clears it).
- A bare number in IP is feet (`10.5` is 10.5 ft); in SI it is metres.
- `deriveSurfaces` returns deeply frozen data. `get` and `ofRoom` are hidden (non-enumerable) properties, so two sets can be compared with a plain deep-equal.
- Room tests are inside `geometry.test.ts` rather than a separate `room.test.ts`.

## Known limits

- No push, move, delete or other edit operations: that is T7.
- Overlapping room volumes are allowed and not validated (risk K7).
- Nothing here is shown in the UI yet (T11 and T14 do that).
- Not tested in a browser: this task has no UI.

## Round 1 changes (architect review)

- `checkSurfaceInvariants` now also recomputes partners from the room geometry, with its own O(rooms²) scan in `invariants.ts` that does not use `surfaces.ts`. A missing link, a wrong overlap, a wrong area or a non-opposite partner is reported with the surface id, even when both sides agree with each other.
- `overrideOf` and `rawOverrideOf` in `surfaces.ts` are shared by derive and the checker. A null or odd `typeOverrides` no longer throws. A bad value reports `<surface>: invalid type override <value>`.
- Check: `npx vitest run --project app src/model --reporter=verbose` shows the `checkSurfaceInvariants(50 rooms)` time next to the derive time.
