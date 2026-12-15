# T35 guide notes (for T37, the owner guide pass)

- Select a wall, floor or roof that is shared with another room (fully or partly). The Inspector's
  surface panel now has a **Parts** list under the existing Partners list.
- One row per part: the boundary (Surface, Outdoors or Ground), for a Surface part the partner room
  and its generic surface name ("Room 2 · Wall 4"), and the area in the project's units.
- A wall with one room against part of it shows a Surface part for that room and an Outdoors part
  (or Ground, for a floor at base 0) for the rest. A lone or fully shared surface shows one part.
- A "Total" line shows the surface area. The parts add up to it to the last displayed digit, in IP
  and SI.
- If two neighbouring rooms overlap each other, the parts can add up to more than the wall. The
  Total line is then replaced by the note "Parts overlap because rooms overlap" (owner answer Q24).
- Parts are display only. Nothing is stored; project files are unchanged.
- Suggested owner check O-P2 (P2-5): build A, put B against part of A's east wall, put C on A; select
  A's east wall and read the list; nudge B and press undo and watch the list follow.
- A part row can differ by one last digit from the same area rounded on its own (two equal partner rooms can show 7.01 and 7.00, or a row can differ from the Partners list), so that the rows add up to the total.
- Any real overlap between partner rooms shows the overlap note, even one well under 1 mm; partners that only touch never show it.
