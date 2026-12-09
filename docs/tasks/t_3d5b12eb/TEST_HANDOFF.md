# T8 test handoff

Branch `feat/t8-app-shell`. Card t_3d5b12eb.

## Setup
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_3d5b12eb
export TMPDIR=$HOME/scratch/t8-test && mkdir -p $TMPDIR
npm ci
```

## Full suite (expected results)
```
npm run typecheck && npm run lint && npm run check:keymap && npm run build
npm test            # 68 files, 1271 tests pass
npm run e2e:firefox # 33 tests pass (headed; xvfb-run is automatic without DISPLAY)
npx playwright test --project=chromium   # 33 tests pass
```
If port 4173 is busy, stop the other server first (the Playwright config needs it).

## Cases (unit: `src/keyboard/*.test.ts`, `src/ui/shell.test.tsx`; e2e: `e2e/keyboard.spec.ts`)
1. AC1 (e2e) Ctrl+Z then click Undo: `__solid.log()` has two `edit.undo` entries, sources `keyboard` then `toolbar`. Both are `ran:false` (nothing to undo) and the status bar says "Undo is not available now". Tooltip of Undo is `Undo (Ctrl+z)`.
2. AC2 (e2e) with `__solid.bindings.apply({'view.home':['k x y'],'view.zoomExtents':['k x z']})`: `k` shows the combo panel (`data-active=true`), typed `k`, 3 candidates (`k m` Keyboard shortcuts, `k x y` Home view, `k x z` Zoom to extents). `x` shows `k x` and 2 candidates. Backspace returns to `k`. Esc: `data-active=false`, nothing ran. A complete match (`k x` bound to Home view) shows "Enter → Home view"; Enter runs `view.home` with source `keyboard`.
3. AC3 (e2e) click the Inspector text input, type `utgsk`: value is `utgsk`, the log is empty, no combo. Esc blurs it; Ctrl+Z then logs `edit.undo`.
4. AC4 (e2e) `bindings.apply({'edit.undo':['Alt+u']})`, reload: Ctrl+Z logs nothing, Alt+u logs `edit.undo`; tooltip reads `Undo (Alt+u)`.
5. AC5 (e2e + unit) press `k` `m`: shortcut dialog opens, keys are paused (Ctrl+Z logs nothing), Esc closes it, then Ctrl+Z works. Unit: a combo in progress is cancelled when `state.dialog` is set, the panel is cleared and the combo never runs; a disabled command's shortcut is consumed and the message is "<name> is not available now"; defaults have no conflicts and hold every R3.8 row whose command exists.
6. AC6/AC8 (unit, `dispatcher.test.ts`, `bindings.test.ts`) `test.previewOnly` (context `pastePreview`, no defaults) and `test.altJ` on `Alt+j`: `tableInputs()` maps contexts, `apply` binds it in `pastePreview` without conflict, `Alt+j` runs the global command in idle and the preview one in a preview. Store reloaded from `solid.keymap.v1` and an export/import round trip keep the context. `createDraft()` equals the table and changing it leaves the table alone. Mode refusal message is "Finish or cancel the paste first".
7. AC7 (e2e) `u` `t` switches the status bar units IP to SI; `g` `s` turns snap off.

## Edge cases
- Corrupt `solid.keymap.v1` (`localStorage.setItem('solid.keymap.v1','{nope')`, reload): defaults work and the status bar shows "Saved shortcuts were not loaded: …".
- Toolbar button of a disabled command: not greyed out of the DOM, has `data-unavailable=true`, still click-runs and reports it.
- A dispatcher that was stopped runs nothing.
- Carry-forward from T5: the dispatcher calls `matcher.cancel()` and clears the panel when a dialog opens (unit test). Tests send events from `document.body` and never assume `composedPath()` holds the global `window`. No closed shadow roots or iframes are used.

## Fix round 1 (architect's nine changes)
Run the suite as above. Then check each item (all are automated):
1. `src/keyboard/dispatcher.test.ts` "notices sent during a run are kept": a test command that calls `ctx.ui.notify('x')` leaves `x` in `getFeedback().message`; `u t` with a throwing `setItem` leaves "Preferences could not be saved". `src/ui/shell.test.tsx` checks the StatusBar shows `x`. The old test "clears the message after the next command runs" is now "leaves the message as it is" (success never writes the message).
2. `src/keyboard/bindings.test.ts`: `loadProblem()` on a fresh store over `{not json` is non-null without a `table()` call. `e2e/keyboard.spec.ts` "a corrupt saved keymap is reported": `__solidNotices` has "Saved shortcuts were not loaded", and Ctrl+Z still logs one `edit.undo`.
3. `bindings.test.ts`: `apply({'edit.undo': ['Bogus+++']})` throws `KeymapFormatError`; the table object, overrides and stored text are unchanged and no listener fires.
4. `dispatcher.test.ts` "bad arguments": a command whose `parseArgs` throws shows `Bad args: count must be positive`; `prefs.setGestures` with an invalid gesture shows `Set mouse gesture: <error>`. `RunEvent.message` is the new core field.
5. `shell.test.tsx`: an unavailable toolbar button has `aria-disabled="true"`, no `disabled` attribute, and still runs on click. E2E clicks on it use `{ force: true }`, because Playwright waits on `aria-disabled` buttons otherwise.
6. `bindings.test.ts`: `dialog.close` modes cover every `ModeKind` (`Record<ModeKind, true>`).
7. `dispatcher.test.ts` pause test has no keypress while paused. Mutation check: with `matcher.cancel()` removed from `pause()` the test fails (done by hand; to repeat, comment out the first `matcher.cancel();` in `pause`, run `npx vitest run src/keyboard/dispatcher.test.ts`, expect 1 failure, restore).
8. Files are now `src/keyboard/t8.tester.test.ts` and `e2e/keyboard.tester.spec.ts`.
9. Comment-only change in `src/ui/ComboPanel.tsx`.
Also: `e2e/prefs.spec.ts` now ignores the keymap notice in its notice helper, because a stored keymap that is invalid (those tests plant one) is now reported, as intended.
Port 4173 must be free for the e2e run.
