# solid owner guide

This guide explains how to use solid, Phases 1 and 2. It is written for the person who owns the project. Every key, gesture and command named here was read from the code (`registry.list()`, `src/prefs/gestures.ts`), not from memory. To start the app, see `README.md`.

> On a Mac, `Ctrl` in this guide means the **Control** key, not Cmd. Cmd shortcuts work only if you bind them in the shortcut manager.

Where it matters this guide writes the Mac form out, for example `Ctrl+Shift+O` is **Control+Shift+O**. A shortcut is never Cmd unless you bind it yourself (section 13).

Words used here:

- **Room**: a box with a footprint (width, depth), a base elevation and a height.
- **Surface**: one of the six faces of a room. The names are **Floor 1**, **Wall 1** to **Wall 4**, and **Roof 1** or **Ceiling 1** (section 4).
- **Plan**: the view from above. The +y direction of the drawing is up on the screen and +x is right.
- **Combo**: a shortcut made of letters typed one after another, such as `s r`. A **chord** is one key with modifiers, such as `Ctrl+Z` (Control+Z on a Mac).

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

### 3.1 Room-first selection (the mouse)

The mouse way: click a room once to select it; click again on one of its surfaces to select that surface; Esc steps back up.

In full (P2-R1; the rules are in `src/features/selection/clickRule.ts`):

- **Click a room that is not selected:** the **whole room** is selected, whichever wall, floor or roof you hit.
- **Click a surface of a room that is already selected as a whole:** that **surface** is selected. Click another surface of the same room: that one.
- **Click another room:** that room is selected instead. **Click empty space:** the selection is cleared.
- **Shift-click** on a room that is not selected adds the room. Shift-click on a surface of a room that is selected as a whole removes the room (Q20).
- The level (room or surface) belongs to the room under the pointer, not to the whole selection. Shift-click on a surface of a room that already has surfaces selected adds that surface, or removes it if it is selected. When the last selected surface of a room is removed, the room is no longer selected.
- Shift-click on empty space keeps the selection.
- The Inspector's surface list still selects that surface when you click a row. `s r` (select the room) and `Ctrl+A` (select all, Control+A on a Mac) work as before.

**Esc steps up** (`selection.stepUp`, default key `Esc`). With surfaces selected, Esc selects their rooms. With rooms selected, Esc clears the selection. With nothing selected it does nothing. During a surface drag, a room drag or a paste preview, Esc still cancels that first and the selection does not change.

**Try it.** With nothing selected, click a room: the whole room highlights. Click a wall of it: only that wall highlights. Press `Esc`: the room again. Press `Esc`: nothing.

**Typing a value, then clicking the canvas.** If you type a new value in an Inspector field and then click the canvas, the value is applied first (one undo step), then the click is handled by the rules above (it adds no undo step). So typing a new width and clicking a wall of that room applies the width and selects that room's wall. One `Ctrl+Z` restores the old width.

**A shortcut you saved earlier wins (Q19, D46).** A key you saved for any command beats a new default key. Example: if in Phase 1 you gave "Clear selection" a second key `Esc`, then `Esc` keeps running "Clear selection" and "Step selection up" has no key until you pick one. The status bar says once at start: `Shortcuts: "Escape" is bound to Clear selection, so "Step selection up" has no key now. Pick one in the shortcut manager.` Notes on this message:

- It names the chord the command lost. If the command has other default keys it keeps them, so "has no key now" is too strong for such a command. It is exact for "Step selection up", whose only default is `Esc`.
- Nothing is written when the app starts. The manager shows no conflict and Save works. The next Save in the manager stores "Step selection up" as unbound, and the message stops. "Reset all" brings back the default keys.
- It applies to any new default key (`Ctrl+Shift+G`, `Ctrl+Shift+O` too).
- **Importing a file in the manager.** Import replaces the draft and nothing is saved until Save. If the file you import gives `Esc` to "Clear selection" (a Phase 1 export with that override), the draft shows the conflict "Escape is used by Step selection up and Clear selection" on both rows, and **Save stays off until you remove Esc from one of them**. Remove it from "Clear selection" (or from "Step selection up"), then Save: that stores the repair and the conflict is gone. A file that does not mention "Clear selection" gives no conflict.
- Two keys you saved yourself on the same chord still show as a conflict.

### 3.2 Drag a surface

- **Drag** a selected surface to push or pull it. The room resizes and snaps to the grid. Esc during a drag restores everything, with no undo step. A drag is one undo step.
- A wall shared with another room moves both rooms' walls together, so they stay adjacent.
- A press that does not move more than 4 px is a click, not a drag.
- Known limit (D50, T13 N3): during a surface drag the selection highlight stays at the wall's stored position until you release. The preview box moves, the highlight does not.

### 3.3 Drag a room

Select a room (one click on it), then press on it and drag.

- In a **straight-on** view the room slides in the plane of the screen and never toward or away from you: in **Top** (plan) it moves in x and y, in **Front** (or Back) in x and z, in **Left** or **Right** in y and z. Moving up or down in a front or side view changes the room's **base elevation**.
- **Straight-on means within 1 degree** of top, bottom, front, back, left or right, in perspective or orthographic (D59). Camera roll does not matter. Use the orbit cube or `v t`, `v f`, `v l` and so on to get there.
- With snapping on, the room's lowest corner on each moved axis lands on a grid line, and its size is kept. All selected rooms move by the same amount, so shared walls stay shared. One `Ctrl+Z` puts it back. Esc during the drag puts it back with no undo step. A white preview shows where it will land.
- **Click first.** A press-and-drag on a room that is not selected moves nothing (Q22). Click it, then drag.
- **Other views.** In any other (tilted) view the room does not move. Once per drag the status bar says: "Rooms move only in a straight-on view (use the orbit cube or a view command)." The click is not affected.
- **Surfaces** (a selected wall, roof or floor) still drag as in section 3.2, in every view.

### 3.4 Arrow keys: nudge to grid lines

- **Arrow keys** nudge. With a surface selected the arrows push the surface (Up and Right push out, Down and Left pull in). With a room selected they move it: Up is +y, Down is -y, Left is -x, Right is +x. **Shift+arrow** goes ten lines (or ten steps).
- **Snapping on:** a nudge goes to the **next grid line** in that direction, so a room or wall that sits between lines comes back onto a line with one press. Every press after that moves a full grid step.
- **Snapping off** (`g s`): a nudge moves exactly one step (Shift: ten steps), from wherever it is.
- A group of rooms nudges by one amount (Q21), so rooms that were off the grid relative to each other stay that way. Snap selection to grid (3.5) fixes each room.
- If a neighbouring room is too thin to give way, the face stops short and the status bar names that room.

### 3.5 Snap selection to grid

**Snap selection to grid** (`selection.snapToGrid`, default `Ctrl+Shift+G`, which is **Control+Shift+G** on a Mac; also a toolbar button). As one undo step it moves every face of each selected room to the nearest grid line, so position and size both end on the grid. With surfaces selected, each selected surface goes to its nearest grid line. It works with snapping on or off.

- A size that would round to zero becomes one grid step.
- **Shared walls stay shared** and move in both rooms: only the walls that shared a plane with a selected room or surface before the snap started move, and each shared wall goes to one line.
- **It does not depend on click order.** Selecting A then B, or B then A, gives the same result, also for walls a fraction of a millimetre apart (T32 F1).
- **Walls less than 0.5 mm apart count as one shared wall.** The tiny gap is kept, not closed. Example: A from x 0 to 4.4998 m and B from 4.5002 m to 7.5002 m, grid 1 m. Select both, snap: A's +x wall lands on 4 m and B's -x wall on 4.0004 m, and the two are still partners. A second snap does nothing.
- If a neighbouring room is too thin to give way, the face stops short and the status bar names that room. Only an unselected room that really blocked a wall is named.
- Check it: draw two rooms that touch at an off-grid wall, select both (`Ctrl+A`), press `Ctrl+Shift+G`. Every face is on a line and the wall is still shared (select it: the Inspector shows the partner). `Ctrl+Z` puts both rooms back in one step.

A mixed selection (a room and a surface of another room) is handled by the room only: arrows, copy and delete act on the room. The Inspector shows "1 room, 1 surface selected" and no fields.

## 4. Names and the Inspector

**Names.** Surfaces have generic names everywhere in the UI: **Floor 1**, **Wall 1** to **Wall 4**, and **Roof 1** or **Ceiling 1**.

- **Wall 1 is the wall the Front view looks at** (its -y face). The walls then count counter-clockwise as seen from above: **Wall 2** is the +x wall, **Wall 3** the +y wall and **Wall 4** the -x wall. In the Top view Wall 1 is the bottom edge of a room on the screen, Wall 2 the right edge, Wall 3 the top edge and Wall 4 the left edge.
- The top reads **Ceiling 1** when its effective type is Ceiling (another room sits on it) and **Roof 1** otherwise. Retyping changes the word, not the number.
- Names never change when you move, resize, retype or undo. They are not saved in the project file: a Phase 1 file opens and saves exactly as before.
- The Inspector's geometry section says "Outward normal: +x" and so on. Partner rows read "Room 2 · Wall 4".

**The Inspector.** Selecting a room shows **Name**, **Base elevation**, **Height**, **Width** and **Depth**, and a table of its six surfaces. **The rows keep the Phase 1 face order**, so they read Floor 1, Roof 1, Wall 3, Wall 1, Wall 2, Wall 4 (the old order: bottom, top, then the +y, -y, +x and -x faces), not Wall 1 to 4. This is on the owner checklist as a question (O-P2-6): do you want the rows ordered by wall number? Nothing was changed.

Type a value with units, for example `9' 6"`, `9.5'`, `2.9 m`. A bad entry shows an error and changes nothing. Each valid edit is one undo step. Switching units is not an undo step.

Selecting a surface shows its **Type**, its **Boundary** (section 6), its partners, its **Parts** (section 6.1) and a **Geometry** disclosure with its four vertices.

**Overrides.** Solid chooses the type automatically. In the Inspector you can set another type. This is an **override**. An override stays on that face when the room changes size, survives later edits and undo and redo, and is marked as overridden. **Reset to automatic** removes it. An override never changes the boundary condition, and the Inspector says so: "The boundary condition comes from the geometry, not from the type."

## 5. Types

| Type | Automatic when |
| --- | --- |
| Floor | the bottom face (a floor on the ground or above grade, or on top of a room below) |
| Roof | the top face with no room above |
| Ceiling | the top face with a room above |
| External wall | a side face that faces outdoors |
| Internal wall | a side face that touches another room |

## 6. Boundary conditions, partners, parts and overlaps

Each surface shows what it faces:

- **Outdoors**: open air, or no room touches the surface.
- **Ground**: the bottom of a room at ground level (base elevation 0).
- **Surface (faces another room)**: another room's surface touches it.

The boundary comes from the **geometry**, not from the type. If you override a wall to Internal wall but nothing touches it, its boundary is still Outdoors.

**Partners.** A surface that faces another surface lists its **partner**: for example "Room 2 · Wall 4". Click the partner row to select it.

**Overlap and "partial".** Two walls may share only part of their area (room B is shorter, or offset, along room A's wall). The Inspector then lists the partner with an **overlap**: the size of the shared patch and its area, such as "3' × 9' · 27.00 ft²". The rest of the wall faces Outdoors. This is a **partial** partner.

**A partly shared surface is not split in the model.** The wall stays one surface with one boundary ("Surface") and one list of overlaps. A later EnergyPlus export has to split it. See `docs/ENERGYPLUS_INTERFACE.md`. The Parts list (next) shows the split on screen only.

### 6.1 The Parts list

Select a wall, floor or roof that is shared with another room, fully or partly. Select the room first, then the surface (click the room, then click the surface, or click a row in the room's surface list). The surface panel has a **Parts** list under the Partners list.

- One row per part: the boundary (Surface, Outdoors or Ground), for a Surface part the partner room and its surface name ("Room 2 · Wall 4"), and the area in the project's units.
- A wall with one room against part of it shows a Surface part for that room and an Outdoors part (or Ground, for a floor at base 0) for the rest. A lone or fully shared surface shows one part.
- A **Total** line shows the surface area. The parts add up to it to the last displayed digit, in IP and SI.
- **Rounding.** The app shares the rounding out by the largest-remainder method: each row is its own value rounded down or up in the last digit, and the rows sum exactly to the Total. So a row can differ by one last digit from the same area rounded on its own, or from the Partners list (two equal partner rooms can show 7.01 and 7.00).
- If two neighbouring rooms overlap each other, the parts can add up to more than the wall. The Total line is then replaced by the note "Parts overlap because rooms overlap" (Q24). Any real overlap between partner rooms shows this note, even one well under 1 mm. Partners that only touch never do.
- Parts are display only. Nothing is stored; project files are unchanged. Moving a room and undoing keep the list correct.

**The O6 case.** Use IP units. In the Top view (`v t`) draw:

- **A:** 12 ft wide (x), 9 ft deep (y), 9 ft high, corner at the origin.
- **B:** 12 ft wide, 6 ft deep, 9 ft high, with its -x wall against A's +x wall and its y range 6 to 12 ft, so it stands against the back third of A's +x wall and sticks out past A.

Draw only A and B at first. Select A (click it). In the Top view a second click lands on A's roof (Roof 1), not on the wall, so do not click the wall there. Instead pick **Wall 2** in A's surface list in the Inspector, or press `v r` first (view from the right, outside) and click the visible wall of A. Either way A's Wall 2 is selected (the Inspector title reads "Surface: Room 1 · Wall 2"). Expected Parts: "Surface — Room 2 · Wall 4: 27.00 ft²", "Outdoors: 54.00 ft²", Total 81.00 ft². Partners: "Room 2 · Wall 4 — 3' × 9' · 27.00 ft² partial".

**Optional, only after the Wall 2 check:** add **C** on top of A: same footprint (12 ft wide, 9 ft deep), 9 ft high, base 9 ft. A's roof becomes a Ceiling (Ceiling 1). C's floor shows one part, "Surface — Room 1 · Ceiling 1"; A's floor shows one part, Ground. Once C exists, a Top click on A's footprint selects C, not A. To select A again, press `v r` and click A's lower wall.

### 6.2 Hover a part: the highlight

Move the mouse over a row of the Parts list and that part lights up on the surface in the 3D view: a cyan, semi-transparent overlay 5 mm in front of the surface, drawn on top of the yellow selection highlight. It works in the perspective and the orthographic view. Move the mouse off the row and it goes.

**Demonstrate it with the Outdoors row** (O6 case above, A's Wall 2 selected). Look at the wall from outside (use `v r`, or orbit): hovering **Outdoors** paints the 6 ft of wall that nobody touches cyan, and it reads clearly over the yellow selection, in both projections. Press the toolbar projection button (or `Ctrl+Shift+O`) and hover again.

**Solid geometry can hide a part.** The overlay sits 5 mm out and is depth-tested like everything else in the scene, so a wall in front of it hides it. In the O6 setup B's walls hide the shared **Surface** strip when you look from outside, and from inside A the wall itself hides the overlay. So hovering the **Surface** row may show nothing, or only a sliver, from some directions. That is not a fault. Look from a direction where nothing stands in front of the strip, or rely on the probe: the automated tests read the Surface and Outdoors rectangles directly from the overlay, not by eye.

**When it clears.** The highlight goes when:

- the pointer leaves the row (or the Parts list goes away);
- the selection changes;
- the rooms change: a room is edited, moved, resized or deleted, or such an edit is undone or redone.

A **Project settings change** (north angle or site) and its undo **keep** the highlight, because the rectangles depend only on the rooms and the selected surface, and the part has not moved.

It is only a picture: not in the model, the undo history or the saved file (hovering adds no undo step). A touch screen has no hover, so there the overlay does not appear.

**What the tests check.** The tester's spec counts cyan pixels for the Outdoors row in each projection (over the yellow selection fill), and the probe `partHighlight` checks the Surface and Outdoors rectangles. Whether the colour reads well on your screen is on the Mac checklist (O-P2-5).

## 7. Units, grid and snap

- `u t` toggles between feet and inches (IP) and metres (SI). The toolbar has **Units: IP** and **Units: SI** buttons too.
- `g s` toggles snap. With snap on, drawing, dragging and nudging land on grid lines (section 3.4). With snap off, values are free. Snap selection to grid works either way (section 3.5).
- The grid size is set in Preferences. It starts at 1 ft.
- Units, grid and snap change the project and the preferences together. They are not undo steps.
- Lengths are shown to 1/16" in IP and 1 mm in SI.

## 8. Navigation, the projection and the orbit cube

With the default mouse bindings:

- **Pan**: drag with the middle button.
- **Orbit**: drag with `Shift` + middle button. Orbit turns about the centre of the selection's box, or the model centre if nothing is selected. A selected wall counts as its own box, so the pivot is not always the selected room.
- **Zoom**: The mouse wheel zooms, with or without Ctrl. Ctrl+middle drag also zooms. (On a Mac, Ctrl means the Control key.) Zoom goes toward the cursor.
- Plain left and plain right clicks are reserved for tools and the context menu. They never move the camera.
- Clicking the **orbit cube** turns the view: a face looks straight at that side, an edge gives a 45 degree view, a corner an isometric view. The cube turns with the main camera. Changes animate for 200 ms (at once if the system asks for reduced motion).
- View keys: `v t` top, `v u` bottom, `v f` front, `v k` back, `v l` left, `v r` right, `v h` home. `f` frames the selection (or the model if nothing is selected): select first, then press `f`. To look straight at a view, use the orbit cube or one of these keys.

On a Mac, Control+left click is turned into a right click by the system, so it cannot be a zoom gesture; for the same reason do not bind a gesture to `Ctrl+Left` on a Mac (K10).

### 8.1 Orthographic view

The 3D view can draw with a perspective camera (the default) or an **orthographic** one. In the orthographic view parallel lines stay parallel and a given length covers the same number of pixels everywhere in the view, near or far. Use it for squaring up walls and reading sizes off the screen.

- **How to switch.** Press `Ctrl+Shift+O` (**Control+Shift+O** on a Mac; Cmd does not stand in for Ctrl), or press the toolbar button. The command is `view.toggleProjection` ("Toggle perspective / orthographic", category View). The button reads **Perspective** or **Orthographic** for the projection in use now, and shows as pressed in orthographic. You can change the key in the shortcut manager.
- **The switch is immediate.** No animation. The point you are looking at stays where it is, and the scale there does not change, so the picture does not jump.
- **Everything works in both.** Pan, orbit, wheel zoom, Ctrl+middle zoom, the orbit cube, Frame selection and Zoom extents work the same way. Clicking, hovering, dragging a surface or a room, drawing a box and the paste ghost all pick and place where the pointer is. Zoom to cursor keeps the point under the pointer still. Click the visible face: the face you see is the one you hit.
- **The orbit cube** keeps its own small perspective camera in both views.
- **It is a preference, not part of the project.** It stays after a reload and for the next project you open. It is not saved in a project file, it is not an undo step, and opening a file does not change it. A preferences record saved before this feature loads as perspective with no message. A stored value that is neither `perspective` nor `orthographic` gives perspective and one message.
- Known limit: deep zoom out is bounded at 2 km, in both projections. In orthographic the camera sits 2 km behind the target.

## 9. Copy, cut and paste

- `Ctrl+C` copy, `Ctrl+X` cut, `Delete` or `Backspace` delete (the Mac delete key is Backspace). They act on rooms. With only a surface selected they report "not available". (On a Mac: Control+C and Control+X, not Cmd.)
- **Paste in place** (`Ctrl+V`): the copy lands exactly on the original. It is selected, so the next move separates them.
- **Paste at cursor** (`Ctrl+Shift+V`): a ghost follows the cursor, snapped to the grid. Click to place it. Esc cancels.
- **Paste adjacent** (`p a`): the ghost sits beside the original. The first side is right (+x).

**Paste preview keys** (while a preview shows):

| Key | Does |
| --- | --- |
| `ArrowRight` | Side right (+x) |
| `ArrowLeft` | Side left (-x) |
| `ArrowUp` | Side back (+y) |
| `ArrowDown` | Side front (-y) |
| `PageUp` | Side above |
| `PageDown` | Side below |
| `Tab` | Next side (right, back, left, front, above, below) |
| `Shift+Tab` | Previous side |
| `Enter` | Place the copy |
| `Escape` | Cancel |

A plain left click also places the copy. A preview is one undo step when placed, and none when cancelled.

During a preview, pan, orbit and zoom still work, the view keys (`v t`, `f` and so on) still work, and so does finishing a dialog (D49). Other commands are refused with "Finish or cancel the paste first". Starting a paste while you drag a surface cancels the drag.

## 10. Save, open and new

- `Ctrl+S` Save: downloads the file `project.solid.json`. `Ctrl+O` Open: choose a file. `Alt+N` New project. (On a Mac: Control+S, Control+O, and Alt is the Option key.)
- **Open asks first.** If the project has unsaved changes, Open (after you pick a good file) and New ask "Discard the changes to the current project?". Cancel keeps your work. A bad file shows its error and asks nothing.
- An opened project uses its own saved units, grid and snap, not your preferences. A new project starts from your preferences.
- The file keeps north angle and site data. It does not keep the projection, and surface names are worked out when the file opens.

## 11. Preferences (`o p`)

Preferences are saved in the browser and stay across reloads. They are defaults for **new** projects. They do not change a project you opened.

- **Units**: Feet and inches (IP) or Metres (SI).
- **Grid size** and **Snap**.
- **Mouse gestures**: Pan, Orbit, Zoom and "Draw box on the ground". Click a row's capture area and press the chord (modifiers and a button, with a click or drag). Click the chip's x to remove it.
  - **Plain left and plain right clicks are refused.** They stay reserved.
  - Two gestures on one chord is a conflict and turns Save off.
  - "Draw box on the ground" must use the left button with a modifier.
  - The button "Reset gestures to defaults" restores the four defaults in the draft.
- The projection (section 8.1) is stored with the preferences but is changed with the toolbar button or `Ctrl+Shift+O`, not in this dialog.

Default gesture table (`src/prefs/gestures.ts`):

| Gesture | Default chord |
| --- | --- |
| Pan | `Middle` |
| Orbit | `Shift+Middle` |
| Zoom | `Ctrl+Middle` (the wheel also zooms, with or without Ctrl) |
| Draw box on the ground | `Alt+Left` |

Save writes the preferences once. Cancel changes nothing.

## 12. Project settings (`p s`)

Project settings hold values for a later EnergyPlus export. They are stored and not used yet. They are saved in the project file, and one Ctrl+Z (Control+Z on a Mac) undoes a change.

- **North angle**, in degrees, clockwise from true north: this is EnergyPlus's North Axis. It turns plan north (the +y direction of the drawing) relative to **true north**. 0 means plan north is true north. A value of -30 is stored as 330.
- **Site**: name, latitude (degrees, north positive, -90 to 90), longitude (east positive, -180 to 180), time zone (hours from GMT, -12 to 14) and elevation. A field may be empty.
- Units, grid and snap are set in Preferences, and the dialog says so.
- A change here (and its undo) does not clear a part highlight (section 6.2).

## 13. The shortcut manager (`k m`)

Open it with `k m`. It lists every command with its shortcuts. Edit a draft, then **Save** or **Cancel**.

- **Two kinds of shortcut.** A **chord** has a modifier or a named key: `Ctrl+Z`, `Shift+ArrowUp`, `Delete`. A **combo** is letters typed in turn: `s r`, `p a`.
- **Combos** run at once when the letters match one shortcut. When a shortcut is complete but also starts a longer one (for example `s` and `s r`), Enter runs the short one. Esc cancels. Backspace removes the last key. Nothing times out.
- **Search** by name, description or keys. You can also capture keys to find what uses them.
- **Capture**: a chord completes at once. Letters build a combo, and Enter confirms. Plain Esc cancels the capture, so it cannot be recorded.
- **Contexts.** Every shortcut chip shows a context tag: **Global** for most commands, **Paste preview** for the paste-side keys. A shortcut runs only in its own context.
- **Shared shortcuts.** The same keys may be used by commands in different contexts. For example `ArrowLeft` is "Nudge left" (Global) and "Paste side left (-x)" (Paste preview). The manager marks these as shared. This is not a conflict.
- **Conflict.** The same keys on two commands in the **same** context is a conflict. Both rows show it, and Save is off until you fix it.
- **Reset** restores one command's defaults. **Reset all** restores everything. A removed Esc shortcut comes back only through Reset, Reset all or importing a file.
- **Export** saves your shortcuts to `solid-keymap.json`. **Import** loads one, replacing the draft; nothing is saved until Save (section 3.1 describes an import that conflicts with `Esc`).
- A browser-reserved key (such as `Ctrl+W`) is flagged.
- Mouse gestures are not in the manager. It points to Preferences.
- **The defaults use Ctrl, not Cmd.** On a Mac that is the Control key. You can bind a Cmd (Meta) shortcut in the manager; until you do, Cmd+Shift+O and the like do nothing.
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
| Edit | Snap selection to grid | `Ctrl+Shift+G` |
| File | New project | `Alt+N` |
| File | Open project | `Ctrl+O` |
| File | Save project | `Ctrl+S` |
| Project | Project settings | `p s` |
| Tool | Select tool | none |
| Tool | Draw box | `b` |
| Units | Toggle units | `u t` |
| Units | Units: IP | none |
| Units | Units: SI | none |
| View | Perspective / Orthographic | `Ctrl+Shift+O` |

## 15. Default shortcut table

Every command in `registry.list()` that has a default key. All are Global unless noted. On a Mac every `Ctrl` here is the **Control** key (for example **Control+Shift+O**).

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
| Step selection up (`selection.stepUp`) | `Esc` (key name `Escape`) |
| Snap selection to grid (`selection.snapToGrid`) | `Ctrl+Shift+G` (Control+Shift+G on a Mac) |
| Toggle perspective / orthographic (`view.toggleProjection`) | `Ctrl+Shift+O` (Control+Shift+O on a Mac) |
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

These commands have no default key. They are used by buttons, the mouse and tests, or you can bind them in the manager: `selection.clear` ("Clear selection"; a key you saved for it earlier keeps working), `selection.pick` ("Pick on canvas": run by the canvas click with `{ roomId, face, shift }`; it is internal to the click and not a shortcut), `room.move` and `room.dragNotice` (run by the room drag), `grid.setSize`, `units.setIP`, `units.setSI`, `tool.select`, `view.zoomExtents`, `view.setOrientation`, `room.setName`, `room.setBaseElevation`, `room.setHeight`, `room.setSize`, `selection.selectSurface`, `surface.push`, `surface.setType`, `surface.resetType`, `prefs.apply`, `prefs.setGestures`, `prefs.resetGestures`, `project.applySettings`, `keymap.apply`, `dialog.close`.

## 16. Save your own shortcuts, then check them

1. `k m`, find "Undo". Remove the `Ctrl+Z` chip, add `Ctrl+Shift+U`, Save. (Adding a shortcut only appends, so `Ctrl+Z` keeps working unless you remove it.) Now `Ctrl+Shift+U` undoes and `Ctrl+Z` does not.
2. Reload the page. It still works.
3. `k m`, Export. Reset all. Import the file. Save. `Ctrl+Shift+U` works again and `Ctrl+Z` stays unbound.

## 17. Known limits

- During a surface drag the selection highlight stays at the wall's stored position until release (D50).
- A partly shared surface is not split into pieces in the model; the Parts list shows the split on screen only (section 6).
- Box rooms only: parts are rectangles. Polygon rooms need a later change.
- A part highlight can be hidden by solid geometry in front of it (section 6.2).
- A room drag works only in straight-on views, within 1 degree (section 3.3).
- The Inspector's surface rows keep the Phase 1 face order (section 4).
- If a hand-edited preferences record has an invalid `drawOnGround` chord, the load shows two contradicting messages (T27, D1; section 2).
- Old preferences may load with "Draw box on the ground" unbound (section 2).
- Rooms may overlap in volume. Paste in place does this on purpose. Nothing checks it.
- Shortcuts follow physical key positions, so non-QWERTY layouts see the QWERTY names.
- Trackpad gestures, touch, non-rectangular rooms, windows and doors, and load calculation are not built.
- Alt-click and Ctrl-click may be taken by some desktops (K10, K17). Rebind in Preferences.
- Deep zoom out is bounded at 2 km in both projections (section 8.1).
