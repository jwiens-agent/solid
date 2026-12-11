# solid owner guide

This guide explains how to use solid, Phase 1. It is written for the person who owns the project. Every key, gesture and command named here was read from the code (`registry.list()`, `src/prefs/gestures.ts`), not from memory. To start the app, see `README.md`.

Words used here:

- **Room**: a box with a footprint (width, depth), a base elevation and a height.
- **Surface**: one of the six faces of a room: Bottom, Top, North, South, East, West wall.
- **Plan**: the view from above. North is up on the screen (+y), east is right (+x).
- **Combo**: a shortcut made of letters typed one after another, such as `s r`. A **chord** is one key with modifiers, such as `Ctrl+Z`.

## 1. The screen

- **Toolbar** (top): buttons for the commands in section 14. Hover a button to see its shortcut. A greyed button cannot run now.
- **Viewport** (centre): the 3D scene with the grid. The **orbit cube** is in its top-right corner. A legend lists the five surface types and their colours.
- **Inspector** (side): shows the selected room or surface.
- **Status bar** (bottom): the last command and its result, the latest message, the units, and Snap on or off. (The pending combo is shown in the Combo panel, not here.)
- **Combo panel**: appears while you type a combo. It lists what the keys so far can still become.

## 2. Draw a room

1. Press `b` (or click **Draw box**).
2. Click one corner on the grid, then the opposite corner. You can also press and drag.
3. A height prompt appears. It starts at 10 ft (3.05 m). Type a height such as `12'`, `12' 6"` or `3.5 m` and press Enter. A bad height keeps the prompt open.
4. The room is added as one undo step. The tool goes back to Select.

Esc cancels a draw at any point, with no undo step.

**Drawing on a roof.** A first click on top of a room starts the new box on that roof. This stacks the new room on the old one. The lower roof becomes a ceiling and the upper floor stays a floor.

**Drawing on the ground (the ground modifier).** Hold **Alt** (Option on a Mac) on the first press, and the box starts on the ground even if the pointer is over a roof. The binding is "Draw box on the ground" in Preferences (section 11). Alt is held with the click, not pressed alone.

- If the browser or desktop swallows Alt-click (some Linux desktops move windows on Alt-drag, Firefox on Windows and Linux shows its menu bar on a lone Alt), bind another chord in Preferences. The capture area shows what the browser really delivers. The chord must use the left button with a modifier.
- Known limit (T27, D1): if a hand-edited saved record has an invalid `drawOnGround` chord and also a camera gesture on `Alt+Left`, the load shows two messages that contradict each other ("using the default for drawOnGround" and "has no chord now"). The other overrides are kept and "Draw box on the ground" ends up unbound. The app itself never writes such a record. Fix it by recording a chord in Preferences.
- Old preferences may load with "Draw box on the ground" unbound (D46). This happens when a camera gesture was saved on `Alt+Left`. The status bar says so once. Open Preferences (`o p`), click the capture area for "Draw box on the ground" and press a chord.

## 3. Select, drag and nudge

- **Click** a surface to select it. **Shift-click** adds or removes one. Click empty space to clear. Shift-click on empty space keeps the selection. `Esc` clears. `Ctrl+A` selects every room.
- With a surface selected, `s` then `r` selects the whole room.
- **Drag** a selected surface to push or pull it. The room resizes and snaps to the grid. Esc during a drag restores everything, with no undo step. A drag is one undo step.
- A wall shared with another room moves both rooms' walls together, so they stay adjacent.
- **Arrow keys** nudge. With a surface selected the arrows push the surface (Up and Right push out, Down and Left pull in). With a room selected they move it one grid step: Up is north, Down is south, Left is west, Right is east. **Shift+arrow** moves 10 steps.
- A press that does not move more than 4 px is a click, not a drag.
- Known limit (D50, T13 N3): during a surface drag the selection highlight stays at the wall's stored position until you release. The preview box moves, the highlight does not.

A mixed selection (a room and a surface of another room) is handled by the room only: arrows, copy and delete act on the room. The Inspector shows "1 room, 1 surface selected" and no fields.

## 4. The Inspector

Selecting a room shows **Name**, **Base elevation**, **Height**, **Width** and **Depth**, and a table of its six surfaces in the order Bottom, Top, North, South, East, West. Type a value with units, for example `9' 6"`, `9.5'`, `2.9 m`. A bad entry shows an error and changes nothing. Each valid edit is one undo step. Switching units is not an undo step.

Selecting a surface shows its **Type**, its **Boundary** (section 6), its partners, and a **Geometry** disclosure with its four vertices.

**Overrides.** Solid chooses the type automatically. In the Inspector you can set another type. This is an **override**. An override stays on that face when the room changes size, survives later edits and undo and redo, and is marked as overridden. **Reset to automatic** removes it. An override never changes the boundary condition, and the Inspector says so: "The boundary condition comes from the geometry, not from the type."

## 5. Types

| Type | Automatic when |
| --- | --- |
| Floor | the bottom face (a floor on the ground or above grade, or on top of a room below) |
| Roof | the top face with no room above |
| Ceiling | the top face with a room above |
| External wall | a side face that faces outdoors |
| Internal wall | a side face that touches another room |

## 6. Boundary conditions, partners and overlaps

Each surface shows what it faces:

- **Outdoors**: open air, or no room touches the surface.
- **Ground**: the bottom of a room at ground level (base elevation 0).
- **Surface (faces another room)**: another room's surface touches it.

The boundary comes from the **geometry**, not from the type. If you override a wall to Internal wall but nothing touches it, its boundary is still Outdoors.

**Partners.** A surface that faces another surface lists its **partner**: for example "Room 2 · West wall". Click the partner row to select it.

**Overlap and "partial".** Two walls may share only part of their area (room B is shorter, or offset, along room A's east wall). The Inspector then lists the partner with an **overlap**: the size of the shared patch and its area, such as "6' × 10' · 60.00 ft²". The rest of the wall faces Outdoors. This is a **partial** partner.

**A partly shared surface is not split in Phase 1.** The wall stays one surface with one boundary ("Surface") and one list of overlaps. A later EnergyPlus export has to split it. See `docs/ENERGYPLUS_INTERFACE.md`.

Moving, resizing, deleting and undoing rooms keep all of this correct.

## 7. Units, grid and snap

- `u t` toggles between feet and inches (IP) and metres (SI). The toolbar has **Units: IP** and **Units: SI** buttons too.
- `g s` toggles snap. With snap on, drawing, dragging and nudging land on grid points. With snap off, values are free.
- The grid size is set in Preferences. It starts at 1 ft.
- Units, grid and snap change the project and the preferences together. They are not undo steps.
- Lengths are shown to 1/16" in IP and 1 mm in SI.

## 8. Navigation and the orbit cube

With the default mouse bindings:

- **Pan**: drag with the middle button.
- **Orbit**: drag with `Shift` + middle button. Orbit turns about the centre of the selection's box, or the model centre if nothing is selected. A selected wall counts as its own box, so the pivot is not always the selected room.
- **Zoom**: the wheel, or drag with `Ctrl` + middle button. Zoom goes toward the cursor.
- Plain left and plain right clicks are reserved for tools and the context menu. They never move the camera.
- Clicking the **orbit cube** turns the view: a face looks straight at that side, an edge gives a 45 degree view, a corner an isometric view. The cube turns with the main camera. Changes animate for 200 ms (at once if the system asks for reduced motion).
- View keys: `v t` top, `v u` bottom, `v f` front, `v k` back, `v l` left, `v r` right, `v h` home, `f` frames the selection (or the model if nothing is selected).

On a Mac, Ctrl+left click is turned into a right click by the system, so it cannot be a zoom gesture; for the same reason do not bind a gesture to `Ctrl+Left` on a Mac (K10).

## 9. Copy, cut and paste

- `Ctrl+C` copy, `Ctrl+X` cut, `Delete` or `Backspace` delete (the Mac delete key is Backspace). They act on rooms. With only a surface selected they report "not available".
- **Paste in place** (`Ctrl+V`): the copy lands exactly on the original. It is selected, so the next move separates them.
- **Paste at cursor** (`Ctrl+Shift+V`): a ghost follows the cursor, snapped to the grid. Click to place it. Esc cancels.
- **Paste adjacent** (`p a`): the ghost sits beside the original. The first side is right (east).

**Paste preview keys** (while a preview shows):

| Key | Does |
| --- | --- |
| `ArrowRight` | Side right (east) |
| `ArrowLeft` | Side left (west) |
| `ArrowUp` | Side back (north) |
| `ArrowDown` | Side front (south) |
| `PageUp` | Side above |
| `PageDown` | Side below |
| `Tab` | Next side (right, back, left, front, above, below) |
| `Shift+Tab` | Previous side |
| `Enter` | Place the copy |
| `Escape` | Cancel |

A plain left click also places the copy. A preview is one undo step when placed, and none when cancelled.

During a preview, pan, orbit and zoom still work, the view keys (`v t`, `f` and so on) still work, and so does finishing a dialog (D49). Other commands are refused with "Finish or cancel the paste first". Starting a paste while you drag a surface cancels the drag.

## 10. Save, open and new

- `Ctrl+S` Save: downloads the file `project.solid.json`. `Ctrl+O` Open: choose a file. `Alt+N` New project.
- **Open asks first.** If the project has unsaved changes, Open (after you pick a good file) and New ask "Discard the changes to the current project?". Cancel keeps your work. A bad file shows its error and asks nothing.
- An opened project uses its own saved units, grid and snap, not your preferences. A new project starts from your preferences.
- The file keeps north angle and site data.

## 11. Preferences (`o p`)

Preferences are saved in the browser and stay across reloads. They are defaults for **new** projects. They do not change a project you opened.

- **Units**: Feet and inches (IP) or Metres (SI).
- **Grid size** and **Snap**.
- **Mouse gestures**: Pan, Orbit, Zoom and "Draw box on the ground". Click a row's capture area and press the chord (modifiers and a button, with a click or drag). Click the chip's x to remove it.
  - **Plain left and plain right clicks are refused.** They stay reserved.
  - Two gestures on one chord is a conflict and turns Save off.
  - "Draw box on the ground" must use the left button with a modifier.
  - The button "Reset gestures to defaults" restores the four defaults in the draft.

Default gesture table (`src/prefs/gestures.ts`):

| Gesture | Default chord |
| --- | --- |
| Pan | `Middle` |
| Orbit | `Shift+Middle` |
| Zoom | `Ctrl+Middle` (the wheel also zooms) |
| Draw box on the ground | `Alt+Left` |

Save writes the preferences once. Cancel changes nothing.

## 12. Project settings (`p s`)

Project settings hold values for a later EnergyPlus export. Phase 1 stores them and does not use them. They are saved in the project file, and one Ctrl+Z undoes a change.

- **North angle**, in degrees, clockwise from true north: this is EnergyPlus's North Axis. It turns plan north (the +y direction of the drawing) relative to **true north**. 0 means plan north is true north. A value of -30 is stored as 330.
- **Site**: name, latitude (degrees, north positive, -90 to 90), longitude (east positive, -180 to 180), time zone (hours from GMT, -12 to 14) and elevation. A field may be empty.
- Units, grid and snap are set in Preferences, and the dialog says so.

## 13. The shortcut manager (`k m`)

Open it with `k m`. It lists every command with its shortcuts. Edit a draft, then **Save** or **Cancel**.

- **Two kinds of shortcut.** A **chord** has a modifier or a named key: `Ctrl+Z`, `Shift+ArrowUp`, `Delete`. A **combo** is letters typed in turn: `s r`, `p a`.
- **Combos** run at once when the letters match one shortcut. When a shortcut is complete but also starts a longer one (for example `s` and `s r`), Enter runs the short one. Esc cancels. Backspace removes the last key. Nothing times out.
- **Search** by name, description or keys. You can also capture keys to find what uses them.
- **Capture**: a chord completes at once. Letters build a combo, and Enter confirms. Plain Esc cancels the capture, so it cannot be recorded.
- **Contexts.** Every shortcut chip shows a context tag: **Global** for most commands, **Paste preview** for the paste-side keys. A shortcut runs only in its own context.
- **Shared shortcuts.** The same keys may be used by commands in different contexts. For example `ArrowLeft` is "Nudge left" (Global) and "Paste side left (west)" (Paste preview). The manager marks these as shared. This is not a conflict.
- **Conflict.** The same keys on two commands in the **same** context is a conflict. Both rows show it, and Save is off until you fix it.
- **Reset** restores one command's defaults. **Reset all** restores everything. A removed Esc shortcut comes back only through Reset, Reset all or importing a file.
- **Export** saves your shortcuts to `solid-keymap.json`. **Import** loads one, replacing the draft; nothing is saved until Save.
- A browser-reserved key (such as `Ctrl+W`) is flagged.
- Mouse gestures are not in the manager. It points to Preferences.
- The defaults use Ctrl, not Cmd. You can bind a Cmd (Meta) shortcut in the manager.
- A click on the canvas gives the keys back to the app: if a text box or a button in the Inspector or toolbar still has the focus, the click moves the focus away, so the next arrow key nudges (D47).

## 14. Toolbar commands

Groups, left to right:

| Group | Button | Shortcut |
| --- | --- | --- |
| Edit | Undo | `Ctrl+Z` |
| Edit | Redo | `Ctrl+Y`, `Ctrl+Shift+Z` |
| Edit | Copy | `Ctrl+C` |
| Edit | Cut | `Ctrl+X` |
| Edit | Paste | `Ctrl+V` |
| Edit | Paste at cursor | `Ctrl+Shift+V` |
| Edit | Paste adjacent | `p a` |
| Edit | Delete | `Delete`, `Backspace` |
| File | New project | `Alt+N` |
| File | Open project | `Ctrl+O` |
| File | Save project | `Ctrl+S` |
| Project | Project settings | `p s` |
| Tool | Select tool | none |
| Tool | Draw box | `b` |
| Units | Toggle units | `u t` |
| Units | Units: IP | none |
| Units | Units: SI | none |

## 15. Default shortcut table

Every command in `registry.list()` that has a default key. All are Global unless noted.

| Command | Shortcut |
| --- | --- |
| Undo (`edit.undo`) | `Ctrl+Z` |
| Redo (`edit.redo`) | `Ctrl+Y`, `Ctrl+Shift+Z` |
| Copy (`edit.copy`) | `Ctrl+C` |
| Cut (`edit.cut`) | `Ctrl+X` |
| Paste in place (`edit.paste`) | `Ctrl+V` |
| Paste at cursor (`edit.pasteAtCursor`) | `Ctrl+Shift+V` |
| Paste adjacent (`edit.pasteAdjacent`) | `p a` |
| Delete (`edit.delete`) | `Delete`, `Backspace` |
| New project (`file.new`) | `Alt+N` |
| Open project (`file.open`) | `Ctrl+O` |
| Save project (`file.save`) | `Ctrl+S` |
| Toggle snap (`grid.toggleSnap`) | `g s` |
| Toggle units (`units.toggle`) | `u t` |
| Keyboard shortcuts (`keymap.openManager`) | `k m` |
| Preferences (`prefs.open`) | `o p` |
| Project settings (`project.openSettings`) | `p s` |
| Draw box (`room.drawBox`) | `b` |
| Select room (`selection.selectRoom`) | `s r` |
| Select all (`selection.selectAll`) | `Ctrl+A` |
| Clear selection (`selection.clear`) | `Escape` |
| Nudge up, down, left, right | `ArrowUp`, `ArrowDown`, `ArrowLeft`, `ArrowRight` |
| Nudge by 10 steps up, down, left, right | `Shift+ArrowUp`, `Shift+ArrowDown`, `Shift+ArrowLeft`, `Shift+ArrowRight` |
| Home view (`view.home`) | `v h` |
| Top view (`view.top`) | `v t` |
| Bottom view (`view.bottom`) | `v u` |
| Front view (`view.front`) | `v f` |
| Back view (`view.back`) | `v k` |
| Left view (`view.left`) | `v l` |
| Right view (`view.right`) | `v r` |
| Frame selection (`view.orbitToSelection`) | `f` |
| Paste side left, right, back, front, above, below (Paste preview) | `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `PageUp`, `PageDown` |
| Paste next side, previous side (Paste preview) | `Tab`, `Shift+Tab` |
| Place paste (Paste preview) | `Enter` |
| Cancel paste (Paste preview) | `Escape` |

These commands have no default key. They are used by buttons and tests, or you can bind them in the manager: `grid.setSize`, `units.setIP`, `units.setSI`, `tool.select`, `view.zoomExtents`, `view.setOrientation`, `room.setName`, `room.setBaseElevation`, `room.setHeight`, `room.setSize`, `selection.selectSurface`, `surface.push`, `surface.setType`, `surface.resetType`, `prefs.apply`, `prefs.setGestures`, `prefs.resetGestures`, `project.applySettings`, `keymap.apply`, `dialog.close`.

## 16. Save your own shortcuts, then check them

1. `k m`, find "Undo". Remove the `Ctrl+Z` chip, add `Ctrl+Shift+U`, Save. (Adding a shortcut only appends, so `Ctrl+Z` keeps working unless you remove it.) Now `Ctrl+Shift+U` undoes and `Ctrl+Z` does not.
2. Reload the page. It still works.
3. `k m`, Export. Reset all. Import the file. Save. `Ctrl+Shift+U` works again and `Ctrl+Z` stays unbound.

## 17. Known limits

- During a surface drag the selection highlight stays at the wall's stored position until release (D50).
- A partly shared surface is not split into pieces in Phase 1 (section 6).
- If a hand-edited preferences record has an invalid `drawOnGround` chord, the load shows two contradicting messages (T27, D1; section 2).
- Old preferences may load with "Draw box on the ground" unbound (section 2).
- Rooms may overlap in volume. Paste in place does this on purpose. Phase 1 does not check it.
- Shortcuts follow physical key positions, so non-QWERTY layouts see the QWERTY names.
- Trackpad gestures, touch, non-rectangular rooms, windows and doors, and load calculation are not in Phase 1.
- Alt-click and Ctrl-click may be taken by some desktops (K10, K17). Rebind in Preferences.
