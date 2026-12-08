# solid: Specification

Status: v1 Phase 1, draft for owner approval.

## 1. Problem

Designers using **fluid** (jwiens-agent/fluid, a hydronic/airside simulator) type each room's load in by hand. They need a companion tool where they model rooms and buildings and compute room loads, which are then applied to fluid's room objects. **solid** is that tool.

v1 Phase 1 builds the foundation: a robust, responsive 3D room/building modeling UI and a first-class, reusable keyboard shortcut system, both driven by a single command API. Load calculation and the link to fluid come in later phases.

## 2. Users

- HVAC designers who model rooms and buildings and want to work fast with the keyboard as well as the mouse.
- The owner, who wants to reuse the shortcut system in other projects.

## 3. Goals (v1 Phase 1, in priority order)

1. **Modeling UI**: robust and responsive 3D room/building modeling.
2. **Keyboard shortcut system**: front and center from the start, modular and reusable. Every action can be bound to a custom shortcut.
3. **One API**: the GUI and the keyboard both drive the same command API.

## 4. Requirements

### R1. Platform and structure
1. A browser app in TypeScript, using React, Three.js and Vite. It runs in current Firefox and Chrome.
2. The shortcut system lives in its own package in the repo (`packages/keymap`). It is framework-agnostic, has no runtime dependencies, has its own README and API docs, and has its own unit tests. Another project can use it without the rest of solid.
3. CI runs on pull requests only: typecheck, lint, unit tests and a production build. The repo is public, so CI minutes are free.

### R2. Command API
1. Every user action is a named, registered **command**, for example `room.drawBox`, `selection.selectRoom`, `surface.nudge`, `edit.copy`, `edit.paste`, `edit.cut`, `edit.undo`, `edit.redo`, `view.orbitToSelection`. A command has an id, a human-readable name and description, optional arguments, and an `isEnabled` check.
2. The GUI (toolbar buttons, menus, mouse tools), the shortcuts and the tests all invoke actions only through the command API. No action has a GUI-only or keyboard-only path.
3. Undo and redo work on the history of model-changing commands. One user action is one undo step: a whole mouse drag, or one nudge.
4. The command registry can list every command, so the shortcut manager can offer all of them for binding.

### R3. Keyboard shortcuts
1. **Any command can be bound** to one or more shortcuts, and every binding can be edited.
2. **Modifier shortcuts**: hold Ctrl, Alt or Shift (or a combination of them) and press one letter or number key. The command runs at once.
3. **Key combo shortcuts**: one or more letter or number keys pressed in sequence, with no modifier.
   - Any unmodified letter or number key starts **combo mode**.
   - After each key, if exactly one shortcut matches the keys so far and no longer shortcut starts with them, it runs at once.
   - If the keys so far are a complete shortcut and also the start of longer ones, **Enter** runs the complete one. Typing another key continues the combo.
   - Enter with no complete match does nothing and ends combo mode.
   - A key that matches nothing ends combo mode and runs nothing.
   - **Esc** cancels a pending combo. **Backspace** removes its last key.
   - There is no timeout.
   - Arrow keys, Esc, Delete, Tab and the F-keys never start a combo. They may be bound as single-key shortcuts (for example, arrows bound to nudge).
4. While a combo is pending, a small on-screen panel shows the keys typed so far and the shortcuts that are still possible, with their command names.
5. Shortcuts are off while focus is in a text field or another editable control, except Esc, which leaves the field.
6. **Shortcut manager** (one central screen):
   - lists every command with its bindings, and can search by command name or by keys;
   - adds, edits and removes bindings by capturing the key press or sequence;
   - shows conflicts, such as two commands with the same shortcut in the same context, before saving;
   - shows clearly where one shortcut is assigned to several commands in different contexts (R3.9): searching by keys lists every command on those keys with its context, and each binding shows its context;
   - resets one binding or all of them to the defaults.
7. Bindings are saved in the browser and survive a reload. They can be exported to and imported from a JSON file.
8. Default bindings follow common conventions: Ctrl+Z undo, Ctrl+Y and Ctrl+Shift+Z redo, Ctrl+C copy, Ctrl+X cut, Ctrl+V paste, Delete delete, arrow keys nudge, Shift+arrow nudge ×10, the combo `s` `r` to select the room of the selected surface, and Esc to clear the selection.
9. **Context-dependent shortcuts** (owner decision, 2026-12-08, Spec amendment 3). Every command belongs to a keyboard **context** (for example *global*, or *paste preview* while a paste is being placed). One shortcut may be assigned to several commands in different contexts, and what it does depends on the context that is active: for example, the arrow keys nudge a surface normally and choose the side during paste adjacent. The same shortcut on two commands in the **same** context is a conflict. A command's context is part of the command's definition, so it is known even when the command has no default shortcut.

### R4. Canvas and navigation
1. A 3D drawing canvas with a ground grid that snaps. The grid size can be edited, and snapping can be turned off.
2. **Orbit cube** (view cube) in a corner. It shows the current orientation, and clicking a face, edge or corner turns the view to it.
3. **Pan** with the middle mouse button. **Orbit** with Shift + middle mouse button. Zoom with the mouse wheel.
4. **Mouse gesture bindings** (owner decision, 2026-12-08): pan, orbit and zoom are mouse gestures, not commands. They are not in the shortcut manager. They are edited in **user preferences**, and each can be bound to any combination of modifier keys (Ctrl, Alt, Shift, Meta) with a left, right or middle button drag. A plain left or right button with no modifier is reserved for selection and context actions and cannot be assigned. The preferences screen shows conflicts. Discrete view actions (for example, turning to a cube face or orbiting to the selection) are commands and can be bound in the shortcut manager.
5. Orbit centers on the selected object or objects (the center of their bounding box). With nothing selected, it centers on the model, or on the grid origin when the model is empty.
6. The canvas stays responsive (no visible lag on orbit, pan, drag or nudge) with at least 50 rooms.

### R5. Rooms and surfaces
1. **Draw box**: the user draws a rectangular footprint on the grid, then enters a floor-to-ceiling height (default 10 ft / 3.05 m). The result is a box room. Each room has an editable base elevation.
2. Every room has six surfaces. Each surface gets an automatic type:
   - the bottom surface is a **floor**;
   - a wall that coincides with another room's wall (fully or partly) is an **internal wall**, otherwise it is an **external wall**;
   - the top surface is a **ceiling** if a room sits directly above it, otherwise it is a **roof**.
3. Automatic types update when the model changes. The user can override the type of any surface in the Inspector. An override sticks until the user resets it to automatic.
4. A surface that is only partly shared stays one surface with one type in Phase 1 (internal if any part is shared). Splitting surfaces is out of scope.
5. **Selection**: click a surface to select it. Shift-click adds to or removes from the selection. While a surface is selected, the combo `s` `r` selects its whole room. Esc clears the selection.
6. **Drag**: dragging a selected surface pushes or pulls it along its normal, which resizes the room. The move snaps to the grid when snapping is on.
7. **Nudge**: arrow keys nudge the selected surface along its normal by one grid step, and Shift+arrow nudges it by ten steps. With a whole room selected, the arrow keys move the room in the plan view's directions.
8. Moving a wall that two rooms share moves it in both rooms, so they stay adjacent.
9. A room can never get a zero or negative size. Such a move is clamped to the grid size.
10. **Copy, cut, paste** (owner decision, 2026-12-08): these work on selected rooms. Copy, cut and delete do nothing when only surfaces are selected. The pasted rooms are selected afterwards. v1 has these paste modes:
   - **Paste in place** (default Ctrl+V): the rooms land in exactly the same position as the originals.
   - **Paste at cursor** (default Ctrl+Shift+V): a ghost of the rooms follows the cursor, snapped to the grid, until a click places it. Esc cancels.
   - **Paste adjacent**: the rooms land directly next to the originals. While the preview shows, the user chooses the side (left, right, front, back, above, below) with the arrow keys (plus Page Up and Page Down for above and below) or by cycling with a key, and confirms with Enter or a click. Esc cancels.
   - Copy and paste will grow more sophisticated in later versions. Each paste mode is therefore a separate placement strategy behind one paste pipeline, so new modes and options can be added without changing the others. Every mode, and every key used inside a paste preview, is a command or binding that can be reassigned.
11. **Undo and redo** cover every model change: draw, drag, nudge, type override, paste, cut, delete and property edits.
12. An **Inspector** panel shows the properties of the selected item (room name, base elevation, height, size, and the type of the selected surface) and lets the user edit them. Edits go through the command API.
13. **EnergyPlus-ready geometry** (owner decision, 2026-12-08, Spec amendment 2). Room loads will later come from EnergyPlus (see R7.3), so the Phase 1 model keeps what an EnergyPlus export needs, even though Phase 1 has no export:
   - Each surface is stored as a planar polygon with an outward normal. Its vertices are ordered counterclockwise as seen from outside the room (the EnergyPlus convention). Phase 1 polygons are rectangles.
   - Each surface has an **outside boundary condition**, kept separately from its type: *outdoors*, *ground* (a floor at grade, base elevation 0, with no room below) or *surface* (it faces another room). It is derived automatically, updates with the model, and shows read-only in the Inspector.
   - Each internal wall, ceiling or floor that faces another room records its **partner** surface (or surfaces) and the **overlap region** with each, in the surface's plane. Phase 1 still does not split surfaces (R5.4). The stored overlap is what a later phase uses to split a partly shared surface into a matched shared piece and an exterior piece, which EnergyPlus requires.
   - The partner links and overlaps update with every model change, and undo and redo restore them.

### R6. Units and files
1. Both IP (ft-in) and SI (m) units, with a switch between them. The model is stored in SI internally.
2. **Save** and **Open** a project as a JSON file with a schema version. A new or opened project starts with an empty undo history.
3. **User preferences** (owner decision, 2026-12-08): units, grid size and snap are saved in the project file and also kept as persistent user preferences in the browser. A new project starts from the user's preferences, and an opened project uses the values saved in it. Preferences also hold the mouse gesture bindings (R4.4). Keyboard shortcuts stay in the shortcut manager (R3.6).
4. **Site and orientation** (Spec amendment 2): the project file holds the building's **north angle** (degrees, default 0) and **site** data (name, latitude, longitude, time zone, elevation), all optional placeholders in Phase 1. They can be edited in a project settings panel, edits are undoable commands, and they survive save and open. Phase 1 uses them for nothing else.

### R7. Documentation
1. A README with how to run the app, an owner guide for using it, and the `packages/keymap` README.
2. `docs/FLUID_INTERFACE.md`: a short note on how solid will later pass room loads to fluid's room objects. It is a sketch, not a contract.
3. `docs/ENERGYPLUS_INTERFACE.md` (Spec amendment 2): a design note, not a contract. It covers:
   - how solid's model maps to EnergyPlus: surface types, boundary conditions, partner surfaces and splitting, vertex order, north angle and site;
   - the planned route: solid generates an EnergyPlus input file (epJSON) with `ZoneHVAC:IdealLoadsAirSystem` per room and no HVAC system, and runs EnergyPlus for room loads. The same file can later feed Spawn of EnergyPlus (Modelica Buildings Library), which also needs it;
   - shading: EnergyPlus computes it from geometry. solid will need to supply windows, overhangs and fins, site shading surfaces (neighbours, trees) and blind controls;
   - the owner's direction on loads: a single peak heating and cooling load per room is acceptable only for the first loads round. The target is transient loads, calculated for **monthly design days on both the cooling and the heating side**. Monthly heating design days are not available as standard design data, so solid will likely have to generate its own from weather data. The note lists the options and their open questions.
4. `docs/FLUID_INTERFACE.md` describes the load hand-off as **time series per room, per design day** (heating and cooling), with the single peak load as the special case for the first round, so that neither project builds around a single number.

## 5. Acceptance criteria (end of Phase 1)

- **A1.** Draw a box room on the grid at a specified height. Its six surfaces are typed automatically (floor, roof, four external walls).
- **A2.** Draw a second room sharing a wall with the first: the shared walls become internal in both rooms. Draw a room on top: the lower roof becomes a ceiling.
- **A3.** Override a surface type in the Inspector. The override survives later edits and undo/redo, and can be reset to automatic.
- **A4.** Select a surface and drag it: the room resizes, snapped to the grid. Arrow keys and Shift+arrow nudge it by 1 and 10 grid steps.
- **A5.** With a surface selected, typing `s` `r` selects the whole room.
- **A6.** Copy, cut, paste, undo and redo all work from the keyboard and from the GUI, with the same results.
- **A6.1.** Paste in place lands exactly on the originals. Paste at cursor shows a ghost that follows the cursor until a click. Paste adjacent places the copy on the side chosen with the arrow keys (or a cycle key). Esc cancels both previews (R5.10).
- **A7.** In the shortcut manager, rebind undo, copy and `s r` to new shortcuts of both types (modifier and combo). The new bindings work, the old ones no longer do, and the new ones survive a reload and an export/import round trip.
- **A8.** Combo behaviour matches R3.3: it runs at once when the match is unique, Enter runs a complete match that also starts longer shortcuts, and Esc and Backspace work. The pending-combo panel shows the candidates.
- **A9.** The manager shows a conflict when two commands get the same shortcut in the same context. Binding one shortcut to two commands in different contexts is allowed, and the manager shows both commands with their contexts; each runs only in its own context (R3.9).
- **A10.** Middle-mouse pan, Shift+middle-mouse orbit and wheel zoom work, and they can be rebound in user preferences to other modifier + button drags (R4.4). Plain left and right clicks are refused there. Orbit centers on the selection. Clicking the orbit cube turns the view.
- **A11.** `packages/keymap` builds and tests on its own, with no imports from the rest of solid.
- **A12.** Every GUI action and every shortcut goes through the command API, which the reviewer checks. The unit tests cover the command API, undo/redo, surface typing, combo matching and conflict detection. The tester does real-browser checks in Firefox and Chrome.
- **A13.** Save a project, reload the page, and open it again: the model is the same. Units, grid size and snap persist as user preferences across reloads, and an opened project uses its own saved values (R6.3).
- **A13.1.** Each surface shows its boundary condition (outdoors, ground or surface). Each internal surface lists its partner surface and overlap, including a partly shared wall. Moving, resizing, deleting and undoing rooms keep them correct (R5.13). North angle and site data survive save and open (R6.4).
- **A14.** CI is green, and the owner guide is updated.

## 6. Constraints

- Work only in this repo. Do no work on the fluid repo. When solid needs something from fluid, post an issue or comment on jwiens-agent/fluid.
- Install no system software on the host. Dependencies go in the project (npm).
- CI runs on pull requests only.

## 7. Out of scope (Phase 1)

- Load calculation (envelope, internal gains, weather) and export to fluid.
- Non-rectangular rooms, sloped roofs, windows and doors, splitting surfaces.
- Multi-user editing and server storage.
- Touch and trackpad gesture tuning beyond the browser defaults.

## 8. Open questions (for later phases)

- The load method (Spec amendment 2): EnergyPlus room loads with ideal loads, on monthly heating and cooling design days, moving to transient loads. Open: how to generate monthly heating design days (not available as standard data), the weather data source, and when to adopt Spawn.
- The exact format for handing loads to fluid's `room` objects: time series per room and design day (R7.4). A single peak load is acceptable only for the first round.
