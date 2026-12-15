#!/usr/bin/env python3
"""Mutation checks for T34 (tester). Usage: mutate.py <repo> <name>; edits the file in place,
the caller restores it with git checkout. Names: tol2, invert, viewaxis, ownsnap."""
import sys

repo, name = sys.argv[1], sys.argv[2]


def sub(path, old, new):
    p = f"{repo}/{path}"
    s = open(p).read()
    if old not in s:
        sys.exit(f"pattern not found in {path}: {old[:50]}")
    open(p, "w").write(s.replace(old, new, 1))


if name == "tol2":
    sub("src/canvas/straightOn.ts", "STRAIGHT_ON_TOLERANCE_DEG = 1;", "STRAIGHT_ON_TOLERANCE_DEG = 2;")
elif name == "invert":
    sub("src/canvas/straightOn.ts", "return angle <= STRAIGHT_ON_TOLERANCE_DEG + 1e-9 ? axis : null;",
        "return angle <= STRAIGHT_ON_TOLERANCE_DEG + 1e-9 ? null : axis;")
elif name == "viewaxis":
    # keep the view-axis component in the delta: it is snapped like the others
    sub("src/canvas/tools/roomDrag.ts", "if (a === axis) continue; // the view-axis part is zero", "")
elif name == "ownsnap":
    # each room snaps its own corner: separate deltas, committed as one move per room
    sub("src/canvas/tools/roomDrag.ts",
        "    d.preview = applyRoomMove(model, d.roomIds, delta);",
        "    const per: Record<string, { dx: number; dy: number; dz: number }> = {};\n"
        "    for (const r of moved) {\n"
        "      const o = { dx: 0, dy: 0, dz: 0 };\n"
        "      for (const a of AXES) {\n"
        "        if (a === axis) continue;\n"
        "        const raw = ray.origin[a] + ray.dir[a] * t - d.start[a];\n"
        "        o[DELTA_KEY[a]] = snapGroupDelta([r], a as RoomAxis, raw, settings.gridSize, settings.snap);\n"
        "      }\n"
        "      per[r.id] = o;\n"
        "    }\n"
        "    (d as unknown as { per: typeof per }).per = per;\n"
        "    d.preview = applyRoomMove(model, d.roomIds, delta);")
    sub("src/canvas/tools/roomDrag.ts",
        "    registry.run('room.move', { roomIds, ...delta }, 'mouse');",
        "    const per = (d as unknown as { per: Record<string, { dx: number; dy: number; dz: number }> }).per;\n"
        "    for (const id of roomIds) registry.run('room.move', { roomIds: [id], ...per[id]! }, 'mouse');")
else:
    sys.exit("unknown mutation")
