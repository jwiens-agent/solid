# T28: Canvas focus and small test gaps

Kanban card: t_9178fe35

## What changed and why

After you clicked a toolbar button (or a list) and then clicked the 3D view, the button kept the keyboard: pressing Enter ran it again. The canvas cancels the press's default action, and that action is what moves the focus. Now a press on the canvas blurs whatever is focused outside the view (D47). The height prompt is inside the view and keeps its focus.

Small extras from the T15b review: a unit test for Esc during a paste preview (n5), cleaner strategy registration with no `as never` (n6), a camera check that proves orbit really orbits (R1), and a wording fix in the T15b owner guide (R2).

## Run it on the Mac

```
npm ci
npm run dev
```

Open the address it prints.

## Manual checks

1. Press Tab until a toolbar button shows its focus ring. Click anywhere on the 3D view. The ring goes away. Press Enter: the button's command does not run.
2. Draw two rooms. Click a wall, click the surface type list in the Inspector, then click another wall in the view. Press the right arrow: the wall moves one grid step and the list does not change.
3. Select a room (click a wall, then `s` `r`), type a new width in the Inspector, click a wall in the view. The width is applied, and one undo (Ctrl+Z) reverts it.
4. Press `b`, click two corners. The height box appears with its text selected. Type a height and click the view: the room is made with that height and the box closes, as before.
5. Paste preview (`Ctrl+C` on a room, then `Ctrl+Shift+V`): pan, orbit and zoom still work, and Esc cancels the preview.

## Files to read, in order

1. `src/canvas/Viewport.tsx`: the new blur at the start of the press handler.
2. `src/canvas/Viewport.test.tsx`: unit test for the rule.
3. `e2e/focus.spec.ts`: new e2e tests with real mouse and keyboard.
4. `src/canvas/tools/drawBox.test.ts`: the n5 test.
5. `src/features/clipboard/commands.ts`: typed strategy list.
6. `e2e/paste-preview.spec.ts`: the orbit view-direction check.
7. `docs/tasks/t_df56b2fb/OWNER_GUIDE.md`: wording fix.

## Known limits

- A text box or list outside the view already lost focus on this click in both test browsers; the toolbar button is the case the rule fixes, so the e2e test for it is the one that fails without the rule.
- Not tested: Safari, and a real Mac keyboard (CI and the sandbox run Firefox and Chromium).
- The README is not touched (T19 does that).
