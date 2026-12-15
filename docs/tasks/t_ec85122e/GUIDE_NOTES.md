# T33 guide notes (for T37)

What `docs/OWNER_GUIDE.md` and `docs/ACCEPTANCE.md` must say about the orthographic view.

## User-facing text

- **Orthographic view.** The 3D view can draw with a perspective camera (the default) or an
  orthographic one. In the orthographic view parallel lines stay parallel and a given length
  covers the same number of pixels everywhere in the view, near or far. Use it for squaring up
  walls and reading sizes off the screen.
- **How to switch.** Press **Ctrl+Shift+O** (on a Mac this is **Control**+Shift+O; **Cmd does
  not stand in for Ctrl**), or press the toolbar button. The button reads **Perspective** or
  **Orthographic** for the projection in use now, and it shows as pressed in orthographic.
  The command is `view.toggleProjection`, category View, and it is listed in the shortcut manager
  so the key can be changed.
- **The switch is immediate.** There is no animation. The point you are looking at stays where it
  is, and the scale there does not change, so the picture does not jump.
- **Everything works in both.** Pan, orbit, wheel zoom (with or without Ctrl), Ctrl+middle zoom,
  the orbit cube, Frame selection and Zoom extents all work the same way. Clicking, hovering,
  dragging a surface, drawing a box and the paste ghost all pick and place where the pointer is.
  Zoom to cursor keeps the point under the pointer still.
- **The orbit cube** keeps its own small perspective camera in both views.
- **It is a preference, not part of the project.** The choice is stored with the other
  preferences, so it is still there after a reload and for the next project you open. It is not
  saved in a project file, it is not an undo step, and opening a file does not change it.
- **Phase 1 preferences keep loading.** A preferences record saved before this change has no
  projection; it loads as perspective, with no message, and loading changes nothing in storage.
  A stored value that is not `perspective` or `orthographic` gives perspective and one message in
  the status area.
- `prefs.apply` accepts `projection` (`"perspective"` or `"orthographic"`).

## For the acceptance list

- P2-R3 / P2-4: toggle by key and by button, instant, same scale at the target; navigation, cube,
  framing and picking work in both; the choice survives a reload and is not in the project file.
- Evidence screenshots: `docs/tasks/t_ec85122e/perspective.png` and `orthographic.png`
  (made by `e2e/ortho.spec.ts`, Chromium, the 3-room model from Zoom extents).

## Known limits to mention

- Very deep zoom out in orthographic is bounded by the same 2 km limit as perspective, and the
  camera sits 2 km behind the target, so clipping is at 1 m to 4 km from that point.
- The projection toolbar button sits in a new `view` toolbar group after the existing groups.
