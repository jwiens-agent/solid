# T2: Command API, store, undo history, modes (owner guide)

Kanban card: t_2885824d (round 1 fixes: t_1d796b36)

## What changed and why
Every action in solid goes through one door: a registered command. This task builds that door. It adds the command registry, the app state store, the undo history (500 steps) and the "mode guard". The mode guard blocks commands while a paste preview is open, except commands that opt in to the preview with `modes: ['idle', 'pastePreview']` (view commands do). It also adds the model types (with the rev 2 north angle and site), the clipboard types, and the first two commands, Undo and Redo. A test hook, `window.__solid`, lets tests and you drive the app from the browser console. Each command declares its keyboard context (`keyContext`, default `global`) for the keymap (SPEC R3.9).

Overview of the API (kept here, not in the README; T19 writes the docs): commands live in `src/features/<area>/commands.ts` and are loaded by `src/core/registerAll.ts`. UI, canvas and keyboard code read state with `useAppState`, `getState` and `subscribe`, and act only through `registry.run(id, args?, source)`.

Round 1 fixes after the architect's review:
- `useAppState(selector, isEqual = Object.is)` (round 2): every render returns the current selector applied to the current state, so a selector may close over props and local state. A component re-renders only when its selection changes; for selectors that return an object or array, pass the exported `shallowEqual`. An allocating selector does not loop. No new dependency.
- Round 2 also: `transact` freezes the new state before it records the history step (a state that cannot be frozen, such as one holding a `Float32Array`, throws and leaves nothing behind). State must be plain data, and values passed to the write methods are frozen in place. The dead `push`, `takeUndo` and `takeRedo` are deleted from `history.ts`. Rule B now also rejects `import()` of `core/store`, `core/history` and `core/context` (a narrow change to T1's `eslint.config.js` and `src/lint-rules.test.ts`, authorized by the architect). Tester files are renamed to `t2.tester.test.ts` and `t2.round1.tester.test.tsx`.
- Every published state is deep-frozen. An in-place write inside `transact` throws and changes nothing (state, history, notifications). Undo and redo still restore the identical model object.
- Rule B is tighter: UI code may import only `installUiPort` from `core/context`. Predicates (`isEnabled`) get a read-only context whose write methods throw an error naming the command.
- `isEnabled` and `run` prepare arguments the same way. Bad arguments give `isEnabled` false and `run` a `bad-args` result.
- Transact, undo and redo commit the history stacks and the state before any listener runs.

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
6. In the console run `__solid.state().project.model.northAngle = 5`. Expected: the console does not throw (DevTools runs in sloppy mode, where a write to a frozen object fails silently). Then run `__solid.state().project.model.northAngle`: still `0`. Run `Object.isFrozen(__solid.state().project.model)`: `true`.
7. `npm test`, `npm run lint`, `npm run typecheck`: all pass.
8. Rule check: put these two lines at the top of `src/ui/Toolbar.tsx` and run `npm run lint`. Remove them again afterwards.
   ```
   import { replaceState } from '../core/store';
   import { createContext } from '../core/context';
   ```
   Expected: two `no-restricted-imports` errors (the output is pasted in the PR body).

## Files worth reading, in order
1. `src/core/command.ts`: the `Command`, `CommandContext` and `UiPort` types.
2. `src/core/state.ts`: app state, defaults, the empty model.
3. `src/core/registry.ts`: register, list, run, mode guard, shared argument preparation, read-only predicate context, `onRun`.
4. `src/core/context.ts`: `transact` (one undo step), settings, prefs, clipboard, undo and redo; commit before notify.
5. `src/core/history.ts`: the undo and redo stacks and the cap; silent `record`/`stepUndo`/`stepRedo` plus `notify`.
6. `src/core/store.ts`: the store, `deepFreeze` and `useAppState`.
7. `src/features/edit/commands.ts`: Undo and Redo.
8. `src/testing/hook.ts` and `src/main.tsx`: the hook and the start-up wiring.
9. `eslint.config.js` (narrow rule B change, see below) and `src/lint-rules.test.ts`.
10. `src/core/*.test.ts` (new: `hardening.test.ts`), `e2e/commands.spec.ts`: the tests.

## Rule B change in eslint.config.js (T1 file)
`eslint.config.js` and `src/lint-rules.test.ts` belong to T1. The architect authorized one narrow change here under rule A: `core/context` joins the restricted imports of rule B, with `installUiPort` allowed (T8 installs the real UiPort). Feature `commands.ts` files are still exempt.

## Known limits
- `UiPort` (dialogs, file picker, camera) does nothing yet; later tasks install the real one.
- New and Open will need to clear the history. `history.clear()` exists, and the file task (T17) will call it from `src/features/file/commands.ts`, which rule B allows.
- Async commands: the mode guard checks at dispatch, not at completion. This is recorded as a plan follow-up before T17 and is not part of T2.
- Types are not made readonly (`Model`, `AppState` keep the §3.2 shapes). Immutability is enforced at runtime by freezing.
- Browser runs: the developer ran Chromium locally; the tester ran Firefox and Chromium in the sandbox; CI runs Firefox and Chrome.
