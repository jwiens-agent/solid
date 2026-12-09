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

## Files to read, in order

1. `src/features/keymap/commands.ts`: the new `keymap.apply` command (validates, then saves through the binding store).
2. `src/ui/shortcuts/contexts.ts`: context labels.
3. `src/ui/shortcuts/model.ts`: chips, shared markers and conflicts from a draft table.
4. `src/ui/shortcuts/useKeyCapture.ts`: key capture while a dialog is open.
5. `src/ui/shortcuts/ShortcutManager.tsx` (+ `.module.css`): the dialog.
6. `src/ui/shortcuts/ShortcutManager.test.tsx` and `e2e/shortcut-manager.spec.ts`: the tests.

## Known limits and notes for the architect

- Plain Esc cannot be recorded as a shortcut: the recorder treats it as cancel (by design). The plan is silent on this; no workaround was invented.
- `edit.copy` and `selection.selectRoom` do not exist yet, so the plan's e2e steps use `grid.toggleSnap` and `units.toggle` instead. The cross-context checks with real commands wait for T15b.
- The "Preferences" link in the manager opens Preferences and discards the unsaved draft. `prefs.open` only runs in idle mode.
- Export downloads the draft (what you see), not only what was saved.
- Import ignores command ids that are not registered and says so.
- Outside the Files list: `src/keyboard/dispatcher.test.ts` now restores the UI port in `afterEach` (test only). The Playwright default port 4173 was held by a stale preview server of another project in the sandbox, so the e2e was run once with a scratch config on another port (not committed).
