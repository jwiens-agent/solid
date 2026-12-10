# T23: Design notes (EnergyPlus, fluid): owner guide

Kanban card: t_c5fe10a1

## What changed and why
Two new design notes, no code: `docs/ENERGYPLUS_INTERFACE.md` (how solid's rooms, surfaces, north angle and site would map to EnergyPlus; the planned ideal-loads route; shading inputs; and four options for monthly heating design days) and `docs/FLUID_INTERFACE.md` (a sketch of handing a load time series per room per design day to fluid). Both say they are design notes, not contracts, and link to each other and to SPEC §8. fluid was only read; nothing there changed and no issue was opened.

## How to look
Open both files on the PR (the GitHub preview is easiest). There is nothing to run, and CI does not run for Markdown-only PRs by design.

## Manual checks
1. Open `ENERGYPLUS_INTERFACE.md` §1.2 (mapping table). Expect room→Zone, surface types, boundaries, north angle, site all matching what the app does.
2. §1.5 vertex table: compare one row with `rectPolygon` in `src/model/geometry.ts`.
3. §4.1: expect four options, each with pros, cons and open questions.
4. §5 Sources: expect the V1–V6 row and a list of what was not checked.
5. `FLUID_INTERFACE.md` §2: expect a JSON sketch with rooms by id and name, design days, and per-room series; §4 lists the open questions.

## Files worth reading, in order
1. `docs/ENERGYPLUS_INTERFACE.md`: mapping, route, shading, loads direction, sources.
2. `docs/FLUID_INTERFACE.md`: the hand-off sketch.
3. `docs/tasks/t_c5fe10a1/TEST_HANDOFF.md`: how the tester checks it.

## Known limits
- Written from the v24.1.0 IDD and the 24.1 I/O Reference. I/O Reference statements for geometry, `Building` and `Site:Location` rest mainly on the architect's V1–V6 checks in PLAN §2; the Sources section lists what was not re-checked (ASHRAE data, weather sources, Kiva, epJSON→IDD conversion, the 2% and 1° limits).
- The JSON numbers are illustrative, not simulation output.
- No tests were run (docs only).
