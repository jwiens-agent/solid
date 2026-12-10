# T17 Save, Open, New: test handoff

Card t_bcab7c1b, branch `feat/t17-save-open-new`, off main fa6a662.

## Setup

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_bcab7c1b
npm ci
export TMPDIR=$HOME/tmp && mkdir -p $TMPDIR
```

## Full suite

```
npx tsc -b && npx eslint . && npx prettier --check .
npx vitest run                 # expect 85 files, 1512 tests, all pass
npm run build
npm run e2e:chromium    # expect 95 passed (8 of them in e2e/file.spec.ts)
npm run e2e:firefox     # expect 95 passed (headed, xvfb on Linux)
```

If port 4173 is taken by another card's preview server, run Playwright with a copy of
`playwright.config.ts` that uses another port (`--port`, `baseURL`, `webServer.url`).
Do not reuse a server built from another branch.

## Rooms in the e2e specs

AC2 draws its three rooms with the real draw tool (`b`, two mouse clicks, the height typed into the prompt). The
type override is set as setup through `file.open { text }` (no Inspector until T14). The other specs build rooms
with `__solid.run('file.open', { text })`. Save, Open, the download and the file chooser are real (Ctrl+S, Ctrl+O,
Playwright `download` and `filechooser`).

## Round 1 (architect review) changes

- `file.save` is now named "Save project" (was "Download project"); `e2e/preferences.spec.ts` Save locators are `exact: true`.
- After the picker, `file.open` runs `registry.run('file.open', { text }, 'dialog')`: mode guard applies, second run event.
- Branch merged with origin/main (T11 included).
- New unit tests in `src/features/file/commands.test.ts`: New uses prefs SI / 0.5 / off after opening IP / 0.3048 / on; selection is
  cleared by Open {text} and by New; picker load gives a second run event (ran true); a mode change to pastePreview while
  the picker is open gives ran false, reason 'mode' and an unchanged project.

## Test cases

| # | What | Input | Expected | AC |
| --- | --- | --- | --- | --- |
| 1 | Round trip | `src/model/project.test.ts` "round trip" | `fromProjectJson(toProjectJson(p))` equals `p` for IP and SI, with a type override | 1 |
| 2 | Rejections | same file, "rejections" | each of: not JSON, wrong format, `schemaVersion` 2 ("made by a newer version of solid"), missing version, bad units, grid 0 / negative / text, bad snap, rooms not a list, bad room, duplicate id, unknown face, unknown type gives its message | 1 |
| 3 | validateRoom | same file | valid room accepted; bad id, name, x, y, base, width 0, depth negative, height 0, overrides gives a message naming the field | 1 |
| 4 | North angle and site | same file, "north angle and site" | 30 + Denver round trips exactly; empty site round trips with nulls; a file without both opens with 0 and an empty site; non-finite northAngle (`1e999`) and each out-of-range site field rejected with the field named; saved JSON has no surface/partner/boundary keys | 7 |
| 5 | Derived data | same file, "derived surfaces" | `deriveSurfaces` of the reopened model deep-equals the saved one for R3, T2, ST3 | 8 |
| 6 | Dirty flag | `src/features/file/commands.test.ts` | units, grid size, snap, northAngle, site each mark the project changed; `file.new` asks (`window.confirm`) when changed; Save, Open, New clear it | 6, 10 |
| 7 | New, Open | same file | Open uses the file's settings and leaves `prefs` identical (same object); history and selection cleared; bad file leaves project, history untouched and notifies the reason; New uses prefs settings, `northAngle` 0, empty site | 5, 9 |
| 8 | Picker | same file | `file.open` with no arguments calls `ui.pickFile`, loads the file, does nothing on null, notifies on a bad or unreadable file | 3 |
| 9 | UI port | `src/core/appUiPort.files.test.ts` | file input clicked, resolves with the chosen file; ignores `cancel`; newer chooser resolves the older with null; download link named after the file | n/a |
| 10 | e2e AC2 | `e2e/file.spec.ts` | 3 mouse-drawn rooms (one stacked, override set by setup): Ctrl+S, reload, draw one room (undo button `data-unavailable="false"`), Ctrl+O + chooser: `project` deep-equals the saved one; undo button `data-unavailable="true"`; Ctrl+Z changes nothing | 2 |
| 11 | e2e AC3 | same | invalid JSON, newer version and duplicate id each leave the project unchanged and show "Could not open the file: ..." in the status bar | 3 |
| 12 | e2e AC4 | same | the `keydown` of Ctrl+S and Ctrl+O has `defaultPrevented` true, and the download and the chooser appear | 4 |
| 13 | e2e AC5 | same | prefs IP / 0.3048 / snap on; open SI / 0.5 / snap off: project shows SI, 0.5, Snap off, prefs unchanged; Alt+N gives IP / 0.3048 / on, no question | 5 |
| 14 | e2e AC9 | same | open northAngle 30 + Denver, Ctrl+S, reload, open the download: unchanged; Alt+N gives 0 and empty site | 9 |
| 15 | e2e confirm | same | after `units.toggle`, Alt+N shows a confirm "Discard ..."; Cancel keeps the project, OK starts a new one | 6 |
| 16 | e2e save clears | same | after `grid.toggleSnap` + Ctrl+S, Alt+N asks nothing | 6 |
| 17 | e2e toolbar | same | New, Open and Save buttons exist; Save downloads `project.solid.json` and the status bar says "Saved project.solid.json" | n/a |

## Edge cases to try by hand or add

- A file with extra keys (`surfaces`, `partners`): opens, extra keys ignored.
- `northAngle: -30` in a file opens as 330.
- Cancel the file chooser by hand: nothing changes, no message.
- Open while the project has unsaved changes: opens without asking (the plan asks only for New).
- Close or reload the tab with unsaved changes: the browser's "leave site?" warning appears. After Save it does not.
- Open a file during a paste preview: the command is refused (modes), status bar says to finish the paste.

## Changed outside the Files list

- `src/core/appUiPort.ts`: real `pickFile` and `download` (the `UiPort` members existed but did nothing).
- `src/keyboard/dispatcher.test.ts`: an existing test used `Alt+N` for its own fake command; it now uses `Alt+M`, because `Alt+N` is `file.new`.
- `src/core/appUiPort.files.test.ts`: new unit tests for the two UI port functions.
