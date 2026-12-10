# T15b: Paste previews (owner guide)

## What changed and why
Two new ways to paste. **Paste at cursor** (`Ctrl+Shift+V`) shows a translucent ghost of the copied
rooms that follows the mouse, snapped to the grid. **Paste adjacent** (`p a`) shows the ghost beside
the originals and lets you pick the side. While a preview is showing, nothing is in the model yet:
Enter (or a plain click) places it as one undo step, Esc throws it away. Only view commands (pan,
orbit, zoom) work during a preview; anything else says "Finish or cancel the paste first".
Shortcuts can now share keys across contexts (arrow keys are both nudge and "move the ghost"); the
shortcut manager shows this as a note, not a conflict. If a preview starts while a mouse button is
down (for example mid-drag), that drag is cancelled so the release can't place anything.

## Run it
```
cd /Users/jwiens/hermes-workspace/repos/solid
npm ci && npm run dev
```
Open the printed address.

## Manual checks
1. Draw a box (`b`). Drawing does not select it: click one of its walls, press `s r`, then `Ctrl+C`.
2. `Ctrl+Shift+V`. A panel "Paste at cursor" appears and a ghost follows the mouse. Expect: the ghost's south-west corner sits on the grid point nearest the cursor; the room list does not change.
3. Click. Expect: the copy is placed there and selected. `Ctrl+Z` removes it in one step.
4. `Ctrl+Shift+V`, then Esc. Expect: ghost gone, nothing changed.
5. `p a`. Expect: ghost on the right, touching. ArrowUp = back, PageUp = above, PageDown = below, Tab cycles sides, Shift+Tab goes back. Enter places it; the shared wall becomes an internal wall.
6. During a preview press `Ctrl+Z`. Expect: the status bar says "Finish or cancel the paste first". Pan with the middle mouse button and zoom: they still work.
7. Toolbar: the "Paste at cursor" and "Paste adjacent" buttons start the same previews.
8. Shortcut manager (`k m`): ArrowLeft appears on both "Nudge left" (Global) and a paste-preview command, marked as shared, not as a conflict. Bind `Enter` to the preview cancel command: that one is a conflict and Save is disabled.
9. Drag a selected wall, and while the button is held press `Ctrl+Shift+V`. Expect: the drag preview disappears, the paste preview starts, and releasing the button changes nothing.

## Files worth reading, in order
1. `src/clipboard/strategies/atCursor.ts`, `adjacent.ts`: where the ghost goes (small, pure).
2. `src/features/paste/commands.ts`: preview commands (confirm, cancel, sides), keyboard context `pastePreview`.
3. `src/features/clipboard/commands.ts`: new paste commands and the Ctrl+Shift+V binding.
4. `src/canvas/ghost.ts`: the translucent ghost and its state for tests.
5. `src/canvas/pointer.ts`, `src/canvas/Viewport.tsx`: preview clicks and the press cancel (`toolsTurnedOff`).
6. `src/ui/PastePreviewPanel.tsx`: the panel; its key hints are read from the live keymap.
7. `e2e/paste-preview.spec.ts`, `e2e/shared-shortcuts.spec.ts`: real-key tests; `src/canvas/pointer.preview.test.ts`, `src/clipboard/strategies/strategies.test.ts`: unit tests.

## Known limits
- Local Firefox e2e was run through a temporary config; the repo's CI run is the reference. Existing `clipboard.spec.ts` AC3 fails in my Firefox-under-Xvfb sandbox on page reload (unrelated to this change; passes in Chromium).
- The ghost's look (colour, translucency) was not checked by pixels, only by its state.
- The N3 follow-up (selection highlight follows drag preview) is not done: `sceneSync.ts` is untouched.
