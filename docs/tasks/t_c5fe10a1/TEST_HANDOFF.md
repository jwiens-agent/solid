# T23 test handoff (card t_c5fe10a1)

Docs-only change. No code, no tests, no CI (CI skips Markdown by design). The PR changes exactly two design notes (AC5); the two files in `docs/tasks/t_c5fe10a1/` are the standard handoff files and are not part of AC5.

## Setup
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_c5fe10a1
git fetch origin
git checkout feat/t23-design-notes
```

## Cases
1. **AC5, only two docs.** Run `git diff --name-only origin/main...HEAD | grep -v '^docs/tasks/t_c5fe10a1/'`. Expected: exactly `docs/ENERGYPLUS_INTERFACE.md` and `docs/FLUID_INTERFACE.md`. No file under `src/`, `.github/`, or fluid.
2. **AC1/AC3/AC4 against PLAN T23** (`docs/PLAN.md`, "T23 — Design notes"). ENERGYPLUS: each note's top says design note, not a contract; sections 1 (mapping table, splitting, vertex order, north angle, site, naming), 2 (planned route, Spawn/IDF open question), 3 (shading: windows/doors, overhangs/fins, site shading, blinds), 4 (loads direction, four options A-D, weather source), 5 Sources incl. V1-V6 (row `PLAN-V`). FLUID: time series per room per design day, JSON sketch, how a fluid room picks it up, open questions. Each note links to the other and to SPEC §8.
3. **Links.** Open both files on GitHub or a Markdown preview; the relative links `FLUID_INTERFACE.md`, `ENERGYPLUS_INTERFACE.md`, `PLAN.md`, `../SPEC.md` must resolve.
4. **Model match.** Compare the mapping table 1.1/1.5 with `src/model/types.ts`, `surfaces.ts`, `geometry.ts` (`rectPolygon`), `project.ts`. Vertex rows in 1.5 must equal `rectPolygon` output (e.g. south: (x0,y0,z1) (x0,y0,z0) (x1,y0,z0) (x1,y0,z1)).
5. **EnergyPlus facts.** Check at least five against the v24.1.0 IDD (https://github.com/NREL/EnergyPlus/blob/v24.1.0/idd/Energy%2B.idd.in): `GlobalGeometryRules` keys; `BuildingSurface:Detailed` boundary keys; `Site:Location` ranges (−90..90, −180..180, −12..14, −300..<8900); `Building` `North Axis`; `ZoneHVAC:IdealLoadsAirSystem` required fields; `SizingPeriod:DesignDay` `Day Type` keys.
6. **fluid read-only.** `git -C /Users/jwiens/hermes-workspace/repos/fluid status --short` is empty; fluid statements (room parameters `mode`, `load_btu_hr`, `setpoint_f`; steady state only; latent is Phase 2) match fluid SPEC.md and docs/SCHEMA.md §8.

## Edge checks
- Statements the author marked "not checked" (ASHRAE data, weather sources, Kiva, epJSON→IDD tool, 2%/1° limits re-read) are honestly labelled in Sources.
- Illustrative numbers in the JSON sketch are labelled as not simulation output.

## Suite
No test suite applies (docs only). Expected pass count: n/a.
