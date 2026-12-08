# T2: Command API, store, undo history, modes (owner guide)

Kanban card: t_2885824d

## What changed and why
Every action in solid will go through one door: a registered command. This task builds that door. It adds the command registry, the app state store, the undo history (500 steps) and the "mode guard", which stops commands from running while a paste preview is open. It also adds the model types (with the rev 2 north angle and site), the clipboard types, and the first two commands, Undo and Redo. A test hook, `window.__solid`, lets tests and you drive the app from the browser console. Each command also declares its keyboard context (`keyContext`, default `global`) for the keymap (SPEC R3.9).

## Run it on the Mac
```
npm ci
npm run dev
```
Open the printed URL, then open the browser console.

## Manual checks
1. Run `__solid.commands()`. Expected: a list with `edit.undo` (default key `Ctrl+Z`) and `edit.redo` (`Ctrl+Y`, `Ctrl+Shift+Z`), each with name, description, category and `keyContext: 'global'`.
2. Run `__solid.run('edit.undo')`. Expected: `{ ran: false, reason: 'disabled' }`, because nothing has been done yet.
3. Run `__solid.run('nope.nothing')`. Expected: `{ ran: false, reason: 'unknown' }`.
4. Run `__solid.log()`. Expected: your two runs, with source `test`.
5. Run `__solid.state().project.model`. Expected: no rooms, `northAngle: 0`, a site with all fields `null`.
6. `npm test`, `npm run lint`, `npm run typecheck`: all pass.
7. Rule check: add `import { replaceState } from '../core/store';` to `src/ui/Toolbar.tsx` and run `npm run lint`. Expected: an error saying only commands change state. Remove the line again.

## Files worth reading, in order
1. `src/core/command.ts`: the `Command`, `CommandContext` and `UiPort` types.
2. `src/core/state.ts`: app state, defaults, the empty model.
3. `src/core/registry.ts`: register, list, run, mode guard, `onRun`.
4. `src/core/context.ts`: `transact` (one undo step), settings, prefs, clipboard, undo and redo.
5. `src/core/history.ts`: the undo and redo stacks and the cap.
6. `src/core/store.ts`: the store and `useAppState`.
7. `src/features/edit/commands.ts`: Undo and Redo.
8. `src/testing/hook.ts` and `src/main.tsx`: the hook and the start-up wiring.
9. `src/core/*.test.ts`, `e2e/commands.spec.ts`: the tests.

## Known limits
- `UiPort` (dialogs, file picker, camera) does nothing yet; later tasks install the real one.
- New and Open will need to clear the history. `history.clear()` exists, and the file task (T17) will call it from within `src/core`.
- The Firefox e2e run and the full Playwright matrix run in CI, not in this task's local check (the Chromium run was done locally).
