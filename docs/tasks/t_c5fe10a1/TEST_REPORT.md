# T23 test report (card t_c5fe10a1)

Docs-only PR (#26, draft), head 122dc52 before this report. No automated tests apply, and no CI checks exist (CI skips Markdown by design). Checks were done by hand.

| # | Case | Result |
|---|---|---|
| 1 | AC5: `git diff --name-only origin/main...HEAD` lists only the two design notes plus `docs/tasks/t_c5fe10a1/{OWNER_GUIDE,TEST_HANDOFF}.md` (standard handoff files). Nothing in src/ or .github/ | PASS |
| 2 | AC1: the EnergyPlus note says "design note, not a contract". Sections: 1 mapping, 2 planned route, 3 shading, 4 loads direction, 5 Sources | PASS |
| 3 | AC3: section 4.1 has options A-D, each with pros, cons and open questions. 4.3 names the SPEC §8 open questions. 4.2 covers the weather source | PASS |
| 4 | AC4: the fluid note says "a sketch, not a contract". It describes a time series per room per design day, heating and cooling, with the single peak as the special case. Section 4 lists 12 open questions | PASS |
| 5 | Links: FLUID_INTERFACE.md, ENERGYPLUS_INTERFACE.md and PLAN.md exist in docs/. ../SPEC.md exists at the repo root. Anchor `#8-open-questions-for-later-phases` matches `## 8. Open questions (for later phases)`. `#5-sources` matches `## 5. Sources` | PASS |
| 6 | IDD v24.1.0 (NREL/EnergyPlus tag v24.1.0, idd/Energy+.idd.in). Checked six objects: GlobalGeometryRules (keys, required fields); BuildingSurface:Detailed (Surface Type keys, Outside Boundary Condition keys, exposure keys, required Construction Name); Site:Location (ranges -90/90, -180/180, -12/14, -300..<8900); Building North Axis; ZoneHVAC:IdealLoadsAirSystem (fields and keys); SizingPeriod:DesignDay (Day Type keys SummerDesignDay, WinterDesignDay) | PASS |
| 7 | Model match: FaceKey, SurfaceType, Model, Site, PROJECT_FORMAT `solid-project`, SCHEMA_VERSION 1, SITE_NAME_MAX 100 and elevation max exclusive 8900 all agree with src/model. The `rectPolygon` rows for south, east, north, west, top and bottom equal table 1.5. A Newell's-method test exists (geometry.test.ts) | PASS |
| 8 | fluid read-only: the local fluid checkout has only an untracked `.DS_Store`, no tracked changes. The note's fluid statements were not re-read against fluid's SPEC and SCHEMA | PASS (partial) |

## Commands
`git diff --name-only origin/main...HEAD`; a download of the v24.1.0 IDD from raw.githubusercontent.com, then awk and grep per object; grep of `src/model/*.ts`; link and heading checks with grep and ls; `gh pr view 26`.

## Full suite
None run: docs only, no code changed.

## Uncovered criteria
None. AC2 was spot-checked on six objects, not on every named field. The author labels the 2% and 1° limits, ASHRAE data, weather sources, Kiva and the epJSON tool as not checked. This report did not check them either.

## Handoff notes
TEST_HANDOFF was clear. The fluid checkout's untracked `.DS_Store` is not a change by this card.
