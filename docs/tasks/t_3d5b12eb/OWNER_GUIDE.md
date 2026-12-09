# T8 — App shell and keyboard wiring (owner guide)

## What changed and why
The keyboard and the toolbar now both go through the command registry. Shortcuts come from each command's `defaultKeys`, plus your saved changes in `solid.keymap.v1`. While you type a multi-key combo, a panel shows the keys so far and what each could finish. The toolbar, status bar and dialog host are real now. Every command's keyboard context reaches the binding table from the registry, even a command that has no default keys, so a later rebinding lands in the right context (R3.9, D34).

## Run it
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_3d5b12eb
npm ci && npm run dev
```
Open the printed address (usually http://localhost:5173).

## Manual checks
1. Hover the Undo button: tooltip `Undo (Ctrl+z)`. Click it: the status bar says "Undo is not available now" (nothing to undo).
2. Press `u` then `t`: the status bar shows SI instead of IP. Press `g` then `s`: it shows "Snap off".
3. Press `k`: the combo panel (bottom left of the viewport) lists `k m  Keyboard shortcuts`. Press `m`: a dialog opens. Press `Esc`: it closes. While it is open, Ctrl+Z does nothing.
4. Click the Inspector text box and type `ut`: only text appears. Esc leaves the box.
5. In the browser console: `__solid.bindings.apply({'edit.undo':['Alt+u']})`, reload. Alt+u now acts as undo and Ctrl+Z does not. Undo with `__solid.bindings.resetAll()`.

## Files worth reading, in order
1. `src/keyboard/bindings.ts` — the binding store and `tableInputs()` (contexts from the registry).
2. `src/keyboard/dispatcher.ts` — attaches the keymap, runs matches, pauses on dialogs.
3. `src/keyboard/feedback.ts` — the pending combo, last result and message.
4. `src/ui/Toolbar.tsx`, `StatusBar.tsx`, `ComboPanel.tsx`, `DialogHost.tsx` — the shell.
5. `src/core/appUiPort.ts` and the small `setDialog` in `src/core/context.ts` — dialogs open through the store (outside the Files list: only core may write state, rule B).
6. `src/features/tool/commands.ts`, `src/features/keymap/commands.ts` — `tool.select`, `keymap.openManager` and `dialog.close` (the last is new, so Esc and the Close button are commands).
7. `src/testing/hook.ts` — `__solid.bindings` for tests (small edit outside the Files list).
8. `e2e/keyboard.spec.ts` and the `*.test.ts(x)` files.

## Known limits
- Preferences and shortcut dialogs are stubs (T10, T16). The Inspector input is test-only.
- Toolbar buttons show the command name, not icons, and only `edit.undo`, `edit.redo` and `tool.select` appear until later tasks add `toolbar` entries.
- The combo panel is always in the page (a 24 px empty box) so the layout and screen readers find it.
- Not tested: real screen-reader announcements; Chrome (only Chromium and Firefox here).
