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
npm test            # 67 files, 1253 tests pass
npm run e2e:firefox # 26 tests pass (headed; xvfb-run is automatic without DISPLAY)
npx playwright test --project=chromium   # 26 tests pass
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
