# T16 Shortcut manager: test handoff

Branch `feat/t16-shortcut-manager`, card t_d58c789d. Name your files `*.tester.test.ts(x)` and `e2e/*.tester.spec.ts`.

## Setup

```sh
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_d58c789d
export TMPDIR=$HOME/tmp && mkdir -p $TMPDIR
npm ci
```

Port 4173 must be free (`vite preview`). Kill any stale `vite preview` first.

## Full suite

```sh
npm run typecheck && npm run lint && npm test --silent && npm run build && npm run check:keymap
npm run e2e:chromium
npm run e2e:firefox          # headed; wraps itself in xvfb-run without a display
```

Expected: vitest 76 files, 1367 tests, all passing (after merging main with T10 and fix round 1). Playwright: 67 tests per browser, all passing in firefox and chromium; `e2e/shortcut-manager.spec.ts` has 8 tests. If port 4173 is busy, copy `playwright.config.ts` with another port and use `-c`.

## Fix round 1 checks (architect's items 1-4)

9. **Item 1, test regex.** In `ShortcutManager.test.tsx`, the test "shows the paste-preview note and no pan, orbit or zoom entry" uses `/(^|\.)(pan|orbit|zoom)$/i`. Expected: it passes with `view.orbitToSelection` registered (main with T10 merged). To confirm it still bites, add `test('view.pan', undefined);` after `test('test.d', undefined);` in `beforeAll`: that test must fail. Remove the line again.
10. **Item 2, keyboard-only add.** Component tests "keyboard only: ..." (Enter adds, Tab is not prevented, Esc cancels, Enter applies a search). E2E test `keyboard only: Enter adds the captured keys and Enter on Save saves them` (both browsers). By hand: open the manager, Tab to "Add a shortcut to Toggle snap", Enter, `Alt+C`, Enter: chip `Alt+c` appears; Tab to Save, Enter: saved.
11. **Item 3, Preferences link.** Component test "Preferences opens directly with a clean draft, and asks first with unsaved changes". By hand: with an unchanged draft the link opens Preferences; after removing a chip it shows "Opening Preferences closes this window and loses your unsaved shortcut changes." with "Discard changes and open Preferences" and "Keep editing"; Keep editing leaves the draft as it was.
12. **Item 4, Esc (option A).** Component test "a removed Esc shortcut comes back with that command Reset, and the hint says so" (uses a test command `test.e` with default `Escape`, because "Clear selection" is not registered yet). The capture hint says plain Esc cannot be recorded and that a removed Esc shortcut comes back only with that command's Reset, Reset all, or by importing a file. The same text is in README.md and OWNER_GUIDE.md (manual check 11).

## What is NOT in the e2e as written in the plan

`edit.copy` and `selection.selectRoom` do not exist yet (T14 and T15a). The e2e uses commands that exist today with the same kinds of keys: `grid.toggleSnap` (was `g s`) takes `Alt+C` and `units.toggle` (was `u t`) takes `Ctrl+Alt+R`. `edit.undo` takes `u n` as in the plan. The Ctrl+Shift+R reserved-warning check is done on `units.toggle`. Ctrl+Y conflict (AC 2) uses `grid.toggleSnap`.

## Test cases

1. **AC 1 rebind, reload, export/import** (e2e `AC1: rebind three commands...`). Press `k` `m`. Remove `Ctrl+z` from Undo, Add shortcut, press `u`, `n`, `Enter`, click "Add shortcut". Same for Toggle snap with `Alt+c` and (after checking capture of `Control+Shift+R` shows `capture-reserved`, then "Cancel capture") Toggle units with `Control+Alt+r`. Save. Expected: dialog closes; `u n`, `Alt+c`, `Ctrl+Alt+r` each add one log entry for their command; `Ctrl+z`, `g s`, `u t` add none; the same after a reload. Reopen, Export: the download is `solid-keymap.json` with `overrides['edit.undo'] = ['u n']`. Reset all restores `Ctrl+z`. Import the file, Save: the bindings are back (`__solid.bindings.all()`).
2. **AC 1 bad import.** Import a file with `"edit.undo":["Ctrl+??"]`. Expected: an alert (`manager-error`) that names `edit.undo`; the draft is unchanged.
3. **AC 2 conflict.** Bind `Ctrl+y` to Toggle snap. Expected: both chips show "Conflict in Global with ..."; summary has 1 item; Save disabled. "Remove the other binding" on the Toggle snap chip removes Redo's `Ctrl+y`; Save enabled.
4. **AC 3 search.** Type `undo` in the search box: `edit.undo` row shown, `view.home` hidden. "Search by keys", press `Ctrl+z`: `edit.undo` listed with tag "Global". Same with `Ctrl+y` and `edit.redo`.
5. **AC 4 dialog pauses keys.** With the manager open, `Ctrl+z`, `Ctrl+y` and `g s` log no commands. Esc during a capture cancels only the capture; a second Esc closes the dialog and nothing is saved (`solid.keymap.v1` stays unset). Keys work again.
6. **AC 5 Reset one.** Remove three chips, click "Reset Redo": only Redo is restored; Save keeps the rest removed.
7. **AC 6.** No row for pan, orbit or zoom; the gesture note mentions Preferences and its button opens Preferences; every chip has a non-empty context tag.
8. **AC 7 component test** (`src/ui/shortcuts/ShortcutManager.test.tsx`): `test.a` to `test.d` bullets, including the `registry.onRun` spy on `keymap.apply` with `test.b: ['ArrowLeft','Ctrl+y']`.

## Edge cases to try by hand or add

- `keymap.apply` through `__solid.run('keymap.apply', {overrides:{'edit.undo':['Ctrl+??']}})`: `ran:false`, `reason:'bad-args'`, message names `edit.undo`; bindings unchanged. Without args: `reason:'disabled'`.
- Combo capture `u n` is shown as `u n` and needs Enter; the "Add shortcut" button appears only when the keys are complete.
- Capture of `Ctrl+w` shows the browser-reserved warning, and adding is allowed (warning only).
- Import a file with an unknown command id: it is ignored and named in the info line.
- Save with the manager opened during a paste preview mode is allowed (`keymap.apply` runs in every mode).
- Test change outside the Files list: `src/keyboard/dispatcher.test.ts` now restores the UI port in `afterEach`.
