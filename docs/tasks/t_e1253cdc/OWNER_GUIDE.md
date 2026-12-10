# T22 owner guide: Project settings (north angle and site)

## What changed and why

solid now has a **Project settings** dialog where you set the building's north angle and the site
(name, latitude, longitude, time zone, elevation). They are stored in the project, so they are saved
and opened with the file, and changing them is one undo step. Phase 1 does not use them for
anything; they are kept for the later EnergyPlus export (R6.4, D31, D32).

## How to run it

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_e1253cdc
npm ci
npm run dev
```

Open the address it prints.

## Manual checks

1. Press `p`, then `s`. The Project settings dialog opens with the north angle `0` and the site
   fields empty. You can type at once (the north angle field has focus).
2. Fill in: north `30`, name `Denver`, latitude `39.75`, longitude `-104.87`, time zone `-7`,
   elevation `5283'`. Click Save. The dialog closes.
3. Press Ctrl+Z: everything goes back to empty in one step. Press Ctrl+Y: it all comes back.
4. Reopen the dialog (the toolbar button "Project settings" does the same as `p s`). Type latitude
   `95`: a red message says the range is -90 to 90, and Save is greyed out. Fix it to `45`.
5. Click Cancel (or press Esc): nothing changes and no undo step is added.
6. Clear the latitude field and Save: the latitude is stored as unset.
7. Press Ctrl+S to download the file, reload the page, press Ctrl+O and choose the file. Open the
   dialog: the same values are there.
8. Close the dialog, press `u` then `t` (switch to metres), reopen: the elevation reads
   `1610.258 m`.
9. While the dialog is open, keyboard shortcuts do nothing outside the fields.

## Files worth reading, in order

1. `src/features/project/commands.ts`: the two commands, `project.openSettings` and `project.applySettings` (validation, one undo step).
2. `src/ui/ProjectSettingsDialog.tsx`: the dialog, its draft, inline checks and Save.
3. `src/ui/DialogHost.tsx`: shows the dialog for `project` (a two-line change).
4. `src/features/project/commands.test.ts` and `src/ui/ProjectSettingsDialog.test.tsx`: unit tests.
5. `e2e/project-settings.spec.ts`: the browser tests, including save and reopen.

## Known limits

- Elevation is shown to the nearest 1/16 inch in IP and 3 decimals in SI. A field you do not touch
  keeps its exact stored value, so nothing drifts.
- Only the latitude, longitude and so on named in the plan are checked, with EnergyPlus's ranges.
- A port clash (another project's preview server on 4173) stopped the default e2e config from
  starting on this machine, so e2e was run through a temporary copy of the config on another port.
  The CI config is unchanged.
