# T37 owner guide: what to look at

This card rewrites the owner guide for Phase 2 and adds the Phase 2 acceptance record. It changes only documents. No code changed.

## What changed

- `docs/OWNER_GUIDE.md` now describes Phases 1 and 2 together. New: the Control-not-Cmd note at the top, room-first selection and Esc, room drag, arrow nudges to grid lines, Snap selection to grid, generic surface names, the Parts list and its hover highlight, the orthographic view, and the mouse wheel zoom sentence.
- `docs/ACCEPTANCE.md` has a new "Phase 2 acceptance" section after the Phase 1 text: an evidence table for P2-1 to P2-8 with test counts, and your Mac checklist O-P2-1 to O-P2-8 with an empty "Owner walk" box under each item. Phase 1 text is unchanged.
- `README.md` has one Phase 2 paragraph.

## What you do (this is the acceptance step)

1. Open the pull request and read `docs/ACCEPTANCE.md`, section "Phase 2 acceptance".
2. On your Mac, in current Firefox and Chrome, run `npm run dev` (or `npm run build && npm run preview`) and walk checklist items O-P2-1 to O-P2-8. The guide section for each item is named in the checklist.
3. Under each item write what you saw, and say if it was Firefox, Chrome or both. There is one question for you in O-P2-6: the Inspector still lists a room's surfaces in the Phase 1 order (Floor 1, Roof 1, Wall 3, Wall 1, Wall 2, Wall 4). Do you want them ordered by wall number? Nothing was changed.
4. Approve the pull request when you are satisfied. It is a draft until then.

## Files worth reading, in order

1. `docs/ACCEPTANCE.md` (Phase 2 section): the evidence and your checklist.
2. `docs/OWNER_GUIDE.md`: sections 3 (selection, drag, nudge, snap), 4 (names), 6.1 and 6.2 (Parts and hover), 8 and 8.1 (zoom, orthographic).
3. `README.md`: the one new paragraph.

## Known limits

- I could not walk the Mac checklist. Only you can.
- No new automated spec was added, so CI is skipped for this docs-only pull request, by design. The test counts in the table were produced in the sandbox at one commit and match the green CI run on the same tree.
