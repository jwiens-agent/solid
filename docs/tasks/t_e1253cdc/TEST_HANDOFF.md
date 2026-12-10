# T22 test handoff: Project settings (north angle and site)

Branch `feat/t22-project-settings`. Card `t_e1253cdc`.

## Setup (exactly as typed)

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_e1253cdc
npm ci
npx playwright install chromium firefox   # only if the browsers are missing
```

If port 4173 is already used by another project's preview server, make a copy of
`playwright.config.ts` that uses another port (both `baseURL` and the `webServer` command
and url) and pass it with `-c`. Do not commit it.

## Full suite

```
npx vitest run                    # expect 90 files, 1565 tests, all pass
npx tsc -b && npx eslint . && npx prettier --check .
npx playwright test --project=chromium
npm run e2e:firefox
```

Developer's last run: vitest 1565 passed; tsc, eslint, prettier clean; e2e 111 passed in chromium and 111 in firefox.

## Test cases

| # | Case | Input | Expected | AC |
| --- | --- | --- | --- | --- |
| 1 | Apply, undo, redo | `registry.run('project.applySettings', { northAngle: 30, site: {name:'Denver', latitude:39.75, longitude:-104.87, timeZone:-7, elevation:1610.26} })` | `ran: true`; one `edit.undo` restores `northAngle` 0 and an all-null site; `edit.redo` re-applies | AC1 |
| 2 | Same values again | same call twice | the second adds no step (undo once reaches the start) | AC1 |
| 3 | Normalising | `{ northAngle: -30 }` | stores 330 | AC1 |
| 4 | Out of range | latitude 91, longitude -181, timeZone 15, elevation -301, NaN | `ran:false`, `reason:'bad-args'`, message names the field and range, model unchanged | AC1 |
| 5 | No arguments | `project.applySettings` and `project.openSettings` | `dialog` becomes `project`, no undo step | AC2 |
| 6 | e2e `p s` | press p, s; type 30, Denver, 39.75, -104.87, -7, `5283'`; Save | model holds them, elevation 1610.258 m +- 1 mm; Ctrl+Z restores all at once, Ctrl+Y re-applies | AC3 |
| 7 | e2e save and open | after 6: Ctrl+S, reload, Ctrl+O + chooser with the download | northAngle and site equal; reopening the dialog shows 30, Denver, 39.75, -104.87, -7, `5283'` | AC4 |
| 8 | e2e latitude 95 | type 95 in latitude | message with "-90 to 90", Save disabled | AC5 |
| 9 | e2e Cancel, Esc | edit a field, then Cancel (or Esc) | dialog closes, model unchanged, no new undo step | AC5 |
| 10 | e2e clear | clear latitude, Save | `site.latitude` is null, other fields kept | AC5 |
| 11 | e2e toolbar | click the "Project settings" toolbar button | the same dialog; with focus off the fields, `u t` does nothing (keys paused); after closing, `u t`, reopen: elevation shows `1610.258 m` | AC6 |
| 12 | Unit: dialog content | `src/ui/ProjectSettingsDialog.test.tsx` | six text inputs, no select or checkbox, note "Units, grid and snap are in Preferences", and the EnergyPlus note | AC7 |

## Edge cases to try by hand

- Type `abc` in a number field: "Enter a number.", Save disabled.
- Site name of 101 characters: message, Save disabled.
- North angle `-30` saves as 330; `400` as 40; blank as 0.
- Elevation `3.05 m` in IP is accepted; `9000 m` and `-301 m` are rejected inline.
- Open the dialog, change nothing, Save: no undo step is added.
- Unchanged fields keep their exact stored value (elevation 1610.26 stays 1610.26, not 1610.2584).
