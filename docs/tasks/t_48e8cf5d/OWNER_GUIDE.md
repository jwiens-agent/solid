# T21 owner guide: preferences, grid and units commands

## What changed and why

Solid now keeps your preferences in the browser (`localStorage`, key `solid.prefs.v1`): units, grid size, snap and mouse gesture bindings. They are kept apart from the keyboard shortcuts (`solid.keymap.v1`), so resetting shortcuts never changes units. At startup the new project takes its units, grid and snap from the preferences. New commands change them: `units.toggle` (`u t`), `units.setIP`, `units.setSI`, `grid.setSize`, `grid.toggleSnap` (`g s`), `prefs.open` (`o p`), `prefs.apply`, `prefs.setGestures`, `prefs.resetGestures`. Changing units, grid or snap writes the project and the preferences together and is not an undo step. Plain Left and Right drags cannot be assigned to pan, orbit or zoom, and one chord cannot serve two gestures. A broken stored value never stops the app: it starts with defaults and reports the problem once.

The keyboard (T8) and the Preferences dialog (T10) do not exist yet, so for now you drive the commands from the browser console.

## How to run it

```
cd <worktree>
npm ci
npm run dev
```

Open the address Vite prints, then open the browser console.

## Manual checks

These checks overwrite `solid.prefs.v1` and `solid.keymap.v1`. Run them in a fresh browser profile or a private window on the dev origin. Otherwise first back up both keys (`copy(JSON.stringify({p: localStorage.getItem('solid.prefs.v1'), k: localStorage.getItem('solid.keymap.v1')}))`) and restore them afterwards.

1. `__solid.state().project.settings` → `{units:'IP', gridSize:0.3048, snap:true}`.
2. `__solid.run('units.toggle')` → `{ran:true}`; the settings now say `SI`. Reload the page: still `SI`.
3. `__solid.run('grid.setSize', {size: 0.5})` → ran true. `__solid.run('grid.setSize', {size: 0})` → `{ran:false, reason:'bad-args', message:…}`.
4. `__solid.run('grid.toggleSnap')`; reload; snap stays off. `localStorage.getItem('solid.prefs.v1')` shows all of it.
5. `__solid.run('prefs.setGestures', {gesture:'orbit', chords:['Left']})` → refused, message mentions R4.4. With `['Middle']` → refused (pan has it). With `['Alt+Right']` → accepted. `__solid.run('prefs.resetGestures')` puts the defaults back.
6. `localStorage.setItem('solid.keymap.v1','x')`, change a unit, reload: the `x` is still there. Remove it: your units stay.
7. `localStorage.setItem('solid.prefs.v1','{oops')`, reload: the app starts with IP, 1 ft, snap on. `window.__solidNotices` has one message. (The status bar shows it from T8 on.)
8. Set pan to `Alt+Left` and orbit to `Middle` with `prefs.setGestures`, then `__solid.run('prefs.resetGestures', {gesture:'pan'})` → refused (bad-args, names orbit); nothing changes. `prefs.resetGestures` with no gesture restores everything. Setting orbit back to `['Shift+Middle']` removes its override.
9. `__solid.state().project.settings` and `.prefs` always match after steps 2–4; `edit.undo` stays disabled.

## Files worth reading, in order

1. `src/prefs/gestures.ts` — pan/orbit/zoom, defaults, the reserved rule, validation and conflicts.
2. `src/prefs/schema.ts` — the stored format; every bad input becomes defaults plus a message.
3. `src/prefs/storage.ts` — load and save; never throws; reports once.
4. `src/prefs/project.ts` — how a new project gets its settings from the preferences.
5. `src/features/units/commands.ts`, `src/features/grid/commands.ts`, `src/features/prefs/commands.ts` — the commands; each checks its arguments before it changes anything.
6. `src/main.tsx` — loads the preferences, builds the first state, starts the saver.
7. `src/prefs/*.test.ts`, `src/features/prefs/commands.test.ts`, `e2e/prefs.spec.ts` — the checks.

## Known limits

- No dialog yet: `prefs.open` and `grid.setSize` without a size call the (still empty) dialog hook. T10 builds the dialog.
- No keyboard until T8, so `u t`, `g s` and `o p` are registered but untested from the keyboard.
- `main.tsx` installs a small notify that stores messages in `window.__solidNotices`. T8 replaces it with the status bar.
- `prefs.apply` publishes once and writes once, even when it changes settings and gestures together (it uses `setProjectSettings(patch, prefsExtra)`). Nothing is stored if any field is invalid.
- Real Google Chrome was not available in the developer sandbox; e2e ran in Firefox and Chromium. CI runs Chrome.
