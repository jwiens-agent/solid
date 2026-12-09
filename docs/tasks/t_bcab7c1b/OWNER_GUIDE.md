# T17 Save, Open, New: owner guide

## What changed and why

solid can now save a project to a file, open one, and start a new one. The file is plain JSON
(`project.solid.json`) with the rooms, units, grid, snap, north angle and site. It has no surface data:
surfaces and their neighbours are worked out again from the rooms after Open, so a file cannot disagree
with its rooms. Open uses the units and grid saved in the file and does not touch your preferences; New
starts from your preferences. Save (the toolbar button is called "Download project"), Open and New are on the toolbar and on `Ctrl+S`, `Ctrl+O` and `Alt+N`.
The page warns before you close it with unsaved changes.

## Run it

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_bcab7c1b
npm ci && npm run dev
```

Open the address `vite` prints.

## Manual checks

1. In the browser console run
   `__solid.run('file.open', { text: JSON.stringify({format:'solid-project',schemaVersion:1,units:'SI',gridSize:0.5,snap:false,rooms:[{id:'A',name:'A',x:0,y:0,width:4,depth:3,base:0,height:3,typeOverrides:{}}]}) })`.
   Expect: status bar shows SI and Snap off; the project has one room (`__solid.state().project`).
2. Press `Ctrl+S`. Expect: a download `project.solid.json`, and no browser "Save page" dialog.
3. Reload, press `Ctrl+O`, choose that file. Expect: the same project (SI, Snap off). Undo is greyed out.
4. Press `Alt+N`. Expect: an empty project and the units from your preferences (IP and snap on by default),
   with no question, because nothing changed since the open.
5. Open a text file that is not JSON through `Ctrl+O`. Expect: status bar "Could not open the file: The file
   is not valid JSON" and the project is as before.
6. Press `u t` (toggle units), then `Alt+N`. Expect: a "Discard the changes?" question. Cancel keeps the
   project.
7. With a change not saved, try to close the tab. Expect: the browser's leave-site warning.

## Files to read, in order

1. `src/model/project.ts`: the file format, `toProjectJson`, `fromProjectJson`, `validateRoom`.
2. `src/features/file/dirty.ts`: the "changed since saved" check and the page-close warning.
3. `src/features/file/commands.ts`: `file.new`, `file.open`, `file.save`.
4. `src/core/appUiPort.ts`: the real file chooser and download.
5. `src/model/project.test.ts`, `src/features/file/commands.test.ts`: unit tests.
6. `e2e/file.spec.ts`: browser tests with real keys, downloads and the file chooser.

## Known limits

- The e2e specs build rooms from a project text, not with the draw tool (T11 is not merged yet).
- Save always names the file `project.solid.json`; there is no file-name prompt yet.
- Only New asks before discarding changes; Open does not (the plan says so), so Open can replace unsaved work.
- The "unsaved changes" question for New is the browser's own `confirm` box, not a solid dialog.
- The beforeunload warning is not covered by an automated browser test (browsers only show it after a
  real user interaction); the dirty flag it relies on is unit tested.

## Design note for the architect

- **Async picker vs synchronous registry.** §3.2 already allows `run` to return a `Promise`, so no core
  change was needed. `file.open` without arguments calls `ctx.ui.pickFile()` first (still inside the key
  press, so the browser allows the chooser), then loads the text exactly as `file.open { text }` does.
  The registry reports `ran: true` at once; errors from the chosen file arrive later through `ui.notify`.
- **Loading a project** (replace project, clear history and selection) needs `replaceState` and
  `history.clear`. `src/features/file/commands.ts` is a `commands.ts`, so rule B lets it call them; no new
  `CommandContext` method was added.
- **Confirmation** uses `window.confirm` (no confirm dialog exists in `DialogId`, and adding one touches
  `core/state.ts` and `DialogHost`). `file.new { discard: true }` skips it. Say if you want a real dialog.
- **Outside the Files list:** `src/core/appUiPort.ts` got the real `pickFile` and `download`; one
  existing dispatcher test moved from `Alt+N` to `Alt+M`.
- The toolbar button for Save is named "Download project" because tests find the Preferences "Save"
  button by a substring name.
- Rooms in the e2e specs come from `file.open { text }`, not the draw tool (T11 not merged).
