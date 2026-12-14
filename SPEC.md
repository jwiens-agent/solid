# solid: Specification

Status: v1 Phase 1 complete (release branch `release/v1` at `445ac62`). Phase 2 (editing fixes) is specified in the **Phase 2** section at the end, which also records the owner's direction for the EnergyPlus and fluid phases. Where Phase 2 changes a Phase 1 rule, the rule is marked *superseded* in place.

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
5. *(Superseded for clicks by Phase 2 P2-R1: a click selects the room first.)* **Selection**: click a surface to select it. Shift-click adds to or removes from the selection. While a surface is selected, the combo `s` `r` selects its whole room. Esc clears the selection.
6. **Drag**: dragging a selected surface pushes or pulls it along its normal, which resizes the room. The move snaps to the grid when snapping is on.
7. *(Superseded for snapping by Phase 2 P2-R6: moves land on grid lines.)* **Nudge**: arrow keys nudge the selected surface along its normal by one grid step, and Shift+arrow nudges it by ten steps. With a whole room selected, the arrow keys move the room in the plan view's directions.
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

---

# Phase 2: editing fixes

Status: draft for owner approval (spec PR "Spec: Phase 2 editing fixes and loads direction").

## P2.1 Problem

The owner's Mac walk-through of Phase 1 (`docs/ACCEPTANCE.md` section 4, O1 to O11) found no defects but several editing gaps: a click selects a surface when the user nearly always wants the room; rooms cannot be dragged; there is no orthographic view; a partly shared wall does not show its parts; surface names use compass words that will not fit rooms with any number of surfaces; and once a room is off the grid there is no easy way to bring it back. Phase 2 fixes these before the loads work starts.

## P2.2 Goals

1. Selecting and moving rooms is fast and predictable with the mouse.
2. Rooms stay aligned to the grid, and can be brought back to it.
3. The model's surface data reads correctly for the later EnergyPlus export (parts of shared walls, generic names).

## P2.3 Requirements

### P2-R1. Room-first selection (replaces the click part of R5.5)
1. A click on a room that is not selected selects that **room** (the whole room, as `s r` does today), whichever of its surfaces was under the pointer.
2. A click on a surface of a room that is already selected selects that **surface**. Further clicks on surfaces of the selected room select those surfaces.
3. A click on another room selects that room instead. A click on empty space clears the selection (unchanged).
4. Shift-click on a room that is not selected adds the room to the selection, or removes it if it is. Shift-click on a surface of a selected room adds or removes that surface.
5. The Inspector's surface list for a selected room stays as it is, and a click on a row there still selects that surface.
6. `s r` (select the room of the selected surface) and `Ctrl+A` keep working.
7. A click on the canvas while an Inspector field is being edited first commits the field (one undo step), then applies the click by the rules above (a separate step). Fixes the O11 observation, where the click picked a surface and applied the width at once.
8. *Proposed by the product manager, confirmed by approving the PR:* `Esc` steps up one level: with surfaces selected it selects their room(s); with rooms selected it clears the selection. This changes the Phase 1 default "Esc clears the selection" (R3.8) only when surfaces are selected.

### P2-R2. Dragging rooms in straight-on views
1. In a **straight-on view** (looking along an axis: plan/top, bottom, front, back, left, right, as set by the orbit cube's faces or the view commands), pressing on a selected room and dragging moves the whole room in the view's plane: plan and bottom move in x/y, front and back in x/z, left and right in y/z. The room's size does not change.
2. The move snaps by P2-R6 when snapping is on. Esc during the drag restores the room with no undo step. The whole drag is one undo step. Moving several selected rooms moves them together.
3. In any other view, pressing on a selected room and dragging does not move it. The status bar says once per drag that rooms move only in a straight-on view. Surface drag (R5.6) is unchanged in every view.
4. How close to an axis the view must be to count as straight-on is left to the architect (state the tolerance in the plan).
5. A room may be dragged into another room in Phase 2. Overlapping volumes become an error before a calculation in a later phase (see P2.8).
6. Moving a room out of contact ends its adjacency, and moving it into contact creates one; types, boundary conditions and partners update as they do for any model change (R5.3, R5.13).

### P2-R3. Orthographic view
1. A command toggles the camera between **perspective** and **orthographic** projection. It is in the shortcut manager (default binding left to the architect, free of conflicts) and has a toolbar control that shows the current projection.
2. Pan, orbit, zoom, the orbit cube, orbit to selection, zoom extents, drawing, picking and dragging all work in both projections.
3. *Proposed by the product manager, confirmed by approving the PR:* the projection is a user preference (kept across reloads), not saved in the project file. New users start in perspective.

### P2-R4. Parts of a partly shared surface
1. The Inspector for a selected surface lists its **parts**: each part that faces another room (boundary condition *Surface*, the partner room and surface name, and the part's area), and each remaining exposed part (boundary condition *Outdoors* or *Ground*, and its area). A fully shared or fully exposed surface shows one part.
2. The part areas add up to the surface's area (to the display precision), shown in the current units.
3. *Proposed by the product manager, the owner may strike it:* hovering a part row highlights that region on the canvas.
4. This is display only, computed from the stored overlaps (R5.13). The model still keeps one surface with one type (R5.4); splitting into separate surfaces is for the export phase.

### P2-R5. Generic surface names
1. Surfaces are shown as **Floor 1**, **Wall 1** to **Wall 4**, and **Roof 1** or **Ceiling 1** (the top surface's name follows its current type), everywhere the UI names a surface (Inspector, partner rows, status messages). No compass words ("west wall") remain in the UI or the docs.
2. Numbers are per room, deterministic, and stable: moving, resizing, retyping or undoing does not renumber a surface. The numbering order is left to the architect (state it in the plan).
3. The scheme must extend to rooms with any number of floors, walls and roofs in later phases ("Wall 1 … Wall n").
4. Internal surface ids and the project file format do not change because of names, and Phase 1 project files open unchanged. User-editable surface names are out of scope.

### P2-R6. Staying on the grid (replaces the snapping part of R5.6 and R5.7)
1. **Snap to grid lines.** With snapping on, every surface drag, room drag and nudge ends on a grid line (a whole multiple of the grid size from the origin), not a whole number of steps from where it started.
   - A nudge moves the surface (or room) to the next grid line in that direction, so an off-grid position comes back onto the grid on the first nudge. Shift+arrow moves to the tenth grid line in that direction.
   - For a room move, the room's corner with the smallest coordinate on each moved axis lands on a grid line. The room's size is kept.
   - The R5.9 rule still applies: no move may give a room a zero or negative size.
   - With snapping off, drags are free and nudges move by exactly one (or ten) grid steps, as in Phase 1.
2. **Snap selection to grid** command (`selection.snapToGrid`, in the shortcut manager and a menu or toolbar entry; default binding left to the architect). As one undo step, it moves every face of each selected room to the nearest grid line (so position and size both end on the grid), or, with surfaces selected, each selected surface to its nearest grid line. A size that would round to zero becomes one grid step. A shared wall moves in both rooms (R5.8).
3. Drawing a box keeps snapping to grid lines as in Phase 1.

### P2-R7. Documentation
1. The owner guide shows room-first selection, room drag, the projection toggle, the parts list, the new names and the grid commands, with no compass surface names left.
2. **F1:** wherever the guide says `Ctrl`, a Mac reader knows it means the **Control** key, not Cmd (one clear note plus Mac wording where it matters). Cmd shortcuts are available only by binding them in the manager (unchanged).
3. **F2:** the guide gives the mouse way to select a room (P2-R1).
4. **Zoom (owner decision, 2026-12-14, keep):** the wheel zooms with or without a modifier, and Ctrl+middle drag also zooms. The guide states both plainly; no code change.
5. `docs/ACCEPTANCE.md` gets a Phase 2 section: the P2 acceptance criteria with their evidence, and an owner checklist for the Mac.

## P2.4 Acceptance criteria (end of Phase 2)

- **P2-1.** A click on an unselected room selects the room; a further click on one of its surfaces selects that surface; a click on another room selects that room; Shift-click adds and removes rooms and surfaces as in P2-R1.4; the Inspector surface list still selects surfaces; Esc steps up as in P2-R1.8.
- **P2-2.** Typing a width in the Inspector, then clicking the canvas, applies the width as one undo step and the click as another, with the selection set by P2-R1 (O11 case).
- **P2-3.** In plan view a selected room drags in x/y, in front view in x/z, in a side view in y/z, snapped to grid lines, as one undo step; Esc restores it; in a non-straight-on view a room drag does not move it and the status bar explains why.
- **P2-4.** The projection toggle switches between perspective and orthographic; navigation, the cube, drawing, picking and dragging work in both; the choice survives a reload.
- **P2-5.** For room A with room B against part of one wall, A's wall lists a *Surface* part with B's wall and its area and an *Outdoors* part with its area, and the areas sum to the wall's area; moving B and undoing keep it correct.
- **P2-6.** Surfaces show as Floor 1, Wall 1 to 4, and Roof 1 or Ceiling 1; numbers do not change on move, resize, retype or undo; no compass names remain in the UI; a Phase 1 project file opens unchanged.
- **P2-7.** With snapping on, a nudge of an off-grid surface or room lands on the next grid line, and a drag ends on a grid line; Snap selection to grid puts every face of the selected rooms on grid lines as one undo step, keeps shared walls shared, and never gives a zero size; with snapping off, Phase 1 behaviour holds.
- **P2-8.** Every new action is a command in the shortcut manager and goes through the command API (A12 still holds). Unit and e2e tests cover P2-1 to P2-7 in Firefox and Chrome. CI is green, the owner guide and `docs/ACCEPTANCE.md` are updated, and the owner's Mac checklist is done.

## P2.5 Constraints

- All Phase 1 constraints (section 6) and acceptance criteria still hold, except where this section supersedes a rule.
- Phase 1 project files and preferences load without loss. Any preferences schema change has a migration with a test.
- `packages/keymap` stays standalone (A11). Change it only if a requirement truly needs it.
- CI runs on pull requests only.

## P2.6 Out of scope (Phase 2)

- Snapping to other rooms' edges and faces (object snap), and align commands. Planned for a later editing round.
- Splitting surfaces in the model, user-editable surface names, non-rectangular rooms, windows and doors.
- Room boolean tools and the overlap error (later phases, P2.8).
- Any EnergyPlus export, loads calculation or fluid link.

## P2.7 Open questions (Phase 2)

- Default bindings for the projection toggle and Snap selection to grid, the straight-on view tolerance and the surface numbering order: left to the architect, stated in the plan.
- The three items marked "proposed by the product manager" (P2-R1.8 Esc steps up, P2-R3.3 projection as a preference, P2-R4.3 hover highlight) are confirmed by approving this PR unless the owner strikes them.

## P2.8 Planned next: EnergyPlus loads and the fluid link (owner direction, 2026-12-14)

Recorded from the owner's answers in `docs/ACCEPTANCE.md` O8 (the questions are in `docs/ENERGYPLUS_INTERFACE.md` 1.9 and `docs/FLUID_INTERFACE.md` section 4). These phases get their own spec section later. Phase 2's design must not close any of this off.

**Model and EnergyPlus (answers to `ENERGYPLUS_INTERFACE.md` 1.9):**
1. Constructions are editable and built from layers of materials. A default set based on ASHRAE 90.1 minimum requirements comes in a later phase.
2. Internal gains and schedules (and infiltration) live in each room object and are also available through templates. Ventilation is not part of solid: solid calculates room loads only. Supply air and air conditions come from the room data or from the fluid simulation.
3. Partner planes match within a 0.5 mm tolerance. Overlapping room volumes are an error before any calculation. Boolean tools let the user add rooms to, or subtract them from, one another.
4. Below-grade walls: EnergyPlus `Foundation` is fine for now; more detail later if needed.
5. to 7. The note's proposals for overridden types and empty site fields are accepted, and the owner agrees with the note on non-rectangular rooms.

**Loads and the fluid link (answers to `FLUID_INTERFACE.md` section 4):**
1. **Time axis:** fluid runs per timestep. For design (sizing), fluid uses solid's ideal-loads data to find peak room, zone and system loads. Then the sized system is simulated against the solid model, **coupled every timestep**: solid calculates the room loads for the step, fluid simulates the system and passes the results back, and solid starts the next step.
2. Where the series lives: the note's proposal is agreed.
3. **Matching:** fluid gets a tool that assigns solid rooms to fluid room components. A fluid room can also have a scheduled load. A check button finds mismatches (a deleted or changed solid room) and offers to delete or update the item.
4. **Units:** fluid converts.
5. **Values:** averages over the step. The step length is variable, from 1 minute to 1 hour.
6. Heating and cooling, both, per room per day.
7. **Setpoints:** fluid inherits them from solid and can override them.
8. Sensible first: agreed.
9. **Rooms:** the room is the lowest-level component in both solid and fluid. Rooms are later combined into HVAC control zones. There is no separate "space" object; "space" means the same as "room".
10. **Who validates (schema ownership):** open; the owner asked for a recommendation, which the architect gives in the plan of the loads phase.
11. **Weather and design days:** from `.epw` and `.ddy` files. Monthly heating design days, if a `.ddy` file lacks them, may get an analogous special format.
12. **First round:** the full series, not only a peak.
