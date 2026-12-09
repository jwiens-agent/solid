# T16 Shortcut manager: owner guide

## What changed and why

The keyboard shortcuts dialog (opened with `k m`) is now a real manager. You can see every command with its shortcuts, search by name, description or keys, or press keys to find what is bound to them, then add, remove, reset, export and import shortcuts. Each shortcut shows its context (for example "Global"). The same keys on two commands in different contexts are allowed and marked "shared"; the same keys twice in one context are a conflict and switch Save off. Changes are a draft until you click Save, which runs a new command `keymap.apply`. Esc or Cancel throws the draft away.

Kanban card: t_d58c789d

## Run it

```sh
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_d58c789d
npm ci && npm run dev
```

Open the URL Vite prints.

## Manual checks

1. Press `k` then `m`. Expected: the manager opens, commands grouped by category, each chip like `Ctrl+z · Global`.
2. Search "undo". Expected: only matching rows.
3. Click "Search by keys", press `Ctrl+Y`. Expected: Redo listed with "Global".
4. On Undo click `×` on `Ctrl+z`, then "Add a shortcut to Undo", press `u`, `n`, `Enter`, click "Add shortcut". Click Save. Expected: dialog closes; `u` `n` now runs Undo; `Ctrl+Z` does nothing; it survives a reload.
5. Bind `Ctrl+Y` to "Toggle snap". Expected: red conflict on both rows and in the summary, Save disabled; "Remove the other binding" fixes it.
6. Capture `Ctrl+W` for any command. Expected: a "Reserved by the browser" warning.
7. Press Esc during a capture: the capture ends and the dialog stays. Press Esc again: the dialog closes without saving.
8. Export, Reset all, Import the file, Save. Expected: your bindings are back.
9. Keyboard only: Tab to "Add a shortcut to Toggle snap", press Enter, press `Alt+C`, press Enter. Expected: the chip `Alt+c` appears. Press Tab during another finished capture: focus moves on. Esc still cancels. Tab to Save, press Enter: the dialog closes and `Alt+C` works.
10. Unsaved changes and Preferences: remove any chip, click the "Preferences" link. Expected: a warning that unsaved changes are lost, with "Discard changes and open Preferences" and "Keep editing". With nothing changed, the link opens Preferences directly.
11. Esc is special (owner decision): on "Clear selection" (once that command exists; until then use any command with an Esc binding) click `×` on `Esc`, Save, reopen the manager (`k` `m`). Expected: the Esc chip is gone. Click "Add a shortcut", press Esc: the capture just cancels, and the hint says plain Esc cannot be recorded. Close the capture and click that command's "Reset". Expected: the `Esc` chip is back (Reset all or importing a file also restore it).

## Files to read, in order

1. `src/features/keymap/commands.ts`: the new `keymap.apply` command (validates, then saves through the binding store).
2. `src/ui/shortcuts/contexts.ts`: context labels.
3. `src/ui/shortcuts/model.ts`: chips, shared markers and conflicts from a draft table.
4. `src/ui/shortcuts/useKeyCapture.ts`: key capture while a dialog is open.
5. `src/ui/shortcuts/ShortcutManager.tsx` (+ `.module.css`): the dialog.
6. `src/ui/shortcuts/ShortcutManager.test.tsx` and `e2e/shortcut-manager.spec.ts`: the tests.

## Known limits and notes for the architect

- Owner decision (2026-12-09, option A): plain Esc cancels a capture and cannot be recorded in the manager. A removed Esc shortcut comes back only through that command's Reset, Reset all, or by importing a file. The manager's capture hint says so.
- `edit.copy` and `selection.selectRoom` do not exist yet, so the plan's e2e steps use `grid.toggleSnap` and `units.toggle` instead. The cross-context checks with real commands wait for T15b.
- The "Preferences" link asks first ("Discard changes and open Preferences" or "Keep editing") when the draft has unsaved changes; a clean draft opens Preferences directly. `prefs.open` only runs in idle mode.
- Export downloads the draft (what you see), not only what was saved.
- Import ignores command ids that are not registered and says so.
- Outside the Files list: `src/keyboard/dispatcher.test.ts` now restores the UI port in `afterEach` (test only). The Playwright default port 4173 was held by a stale preview server of another project in the sandbox, so the e2e was run once with a scratch config on another port (not committed).
