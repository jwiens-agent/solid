# T30 guide notes (for T37 to collect into the owner guide)

What `docs/OWNER_GUIDE.md` must say after T30 (P2-R1, D52, D53, D54):

## Selecting with the mouse (replaces "a click selects a surface")
- Click a room that is not selected: the **whole room** is selected, whichever wall, floor or roof you hit.
- Click a surface of a room that is already selected as a whole: that **surface** is selected. Click another surface of the same room: that one.
- Click another room: that room is selected instead. Click empty space: the selection is cleared.
- Shift-click on a room that is not selected: adds the room. Shift-click on a surface of a room selected as a whole: removes the room (Q20).
- The level (room or surface) belongs to the room under the pointer, not to the whole selection. Shift-click on a surface of a room that has surfaces selected: adds that surface, or removes it if it is selected. When the last selected surface of a room is removed, the room is no longer selected.
- Shift-click on empty space keeps the selection (unchanged).
- The Inspector's surface list still selects that surface when you click a row. `s r` (select the room) and `Ctrl+A` (select all) work as before.

## Esc steps up
- `Esc` with surfaces selected: selects their rooms. `Esc` with rooms selected: clears the selection. With nothing selected it does nothing.
- During a surface drag or a paste preview, `Esc` still cancels that first, and the selection does not change.
- Shortcut table: the row "Clear selection (`selection.clear`) `Escape`" becomes "Step selection up (`selection.stepUp`) `Escape`". "Clear selection" stays in the manager with no default key. It is listed with the commands that have no default key, and you can bind it yourself. A key you saved for it earlier keeps working.
- New command with no default key: "Pick on canvas" (`selection.pick`), run by the canvas click. Its arguments are `{ roomId, face, shift }`.

## A shortcut you saved earlier (Q19/D46)
- A key you saved for any command wins over a new default key. Example: if you gave "Clear selection" a second key `Esc` in Phase 1, `Esc` keeps running "Clear selection" and "Step selection up" has no key until you pick one.
- When this happens the status bar says once at start: `Shortcuts: "Escape" is bound to Clear selection, so "Step selection up" has no key now. Pick one in the shortcut manager.` The manager shows no conflict and Save works.
- Nothing is written when the app starts. The next Save (or Import) in the manager stores "Step selection up" as unbound, and the message stops. "Reset all" brings back the default keys.
- Applies to any new default key (T32 `Ctrl+Shift+G`, T33 `Ctrl+Shift+O` too). Two keys you saved yourself on the same chord still show as a conflict.

## Typing a value, then clicking the canvas
- If you type a new value in an Inspector field and then click the canvas, the value is applied first (one undo step), then the click is handled by the rules above (it adds no undo step). So typing a new width and clicking a wall of that room applies the width and selects that wall. One `Ctrl+Z` restores the old width.

## Owner checklist items for T37
- With nothing selected, click a room: the whole room highlights. Click a wall of it: only that wall highlights. Press `Esc`: the room again. Press `Esc`: nothing.
