# T31 guide notes (for T37 to fold into docs/OWNER_GUIDE.md)

- Surfaces now have generic names everywhere in the UI: **Floor 1**, **Wall 1** to **Wall 4**, and **Roof 1** or **Ceiling 1**.
- Wall 1 is the wall the Front view looks at (the −y wall). Walls then count counter-clockwise seen from above: Wall 2 is the +x wall, Wall 3 the +y wall, Wall 4 the −x wall.
- The top reads **Ceiling 1** when its effective type is ceiling (another room sits on it) and **Roof 1** otherwise. Retyping changes the word only; the number stays 1.
- Names never change when you move, resize, retype or undo, and they are not saved in the project file: a file from Phase 1 opens and saves exactly as before.
- The Inspector's geometry section says "Outward normal: +x" (no "east"). Partner rows read "Room 2 · Wall 4".
- Paste-preview side commands are now "Paste side left (−x)", "right (+x)", "back (+y)", "front (−y)". Compass words remain only in Project settings (north angle, latitude, longitude).
- The Inspector's surface list order is unchanged (Floor 1, Roof 1, then Wall 3, Wall 1, Wall 2, Wall 4, from the Phase 1 face order). Re-ordering the rows by wall number is a possible later tidy-up.
