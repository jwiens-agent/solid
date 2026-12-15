# T37 test handoff

Docs-only change. No code, no new spec. CI is skipped for this PR by design (paths-ignore); there is no `ci` run to wait for.

## Setup

```
git clone --depth 1 --branch docs/t37-phase2-guide /Users/jwiens/hermes-workspace/repos/solid ~/scratch/t_4f9f58d8-test/solid
cd ~/scratch/t_4f9f58d8-test/solid && npm ci
```

(Use the PR head if the clone path differs. Never use /tmp. Delete the scratch folder afterwards.)

## Cases

1. **AC1 compass words.** Run `grep -niE '\b(north|south|east|west)\b' docs/OWNER_GUIDE.md README.md`. Expected: exactly 4 hits, all in `docs/OWNER_GUIDE.md` and all about the site or the north angle (Project settings change; file keeps north angle; "North angle" bullet; "Site" bullet). README.md: no hit.
2. **AC2 commands and keys.** In `docs/OWNER_GUIDE.md` find `selection.stepUp` (Esc, section 3.1 and the table in section 15), `selection.snapToGrid` (Ctrl+Shift+G, Control+Shift+G on a Mac, sections 3.5 and 15), `view.toggleProjection` (Ctrl+Shift+O, Control+Shift+O on a Mac, sections 8.1 and 15). Compare with the code: `src/features/selection/commands.ts`, `src/features/gridSnap/commands.ts`, `src/features/view/commands.ts`. `selection.pick` appears only as "internal to the click and not a shortcut" (end of section 15). Expected: keys match the code.
3. **AC3 sentences, verbatim.** `grep -c` each, expected 1:
   - F1: "On a Mac, `Ctrl` in this guide means the **Control** key, not Cmd. Cmd shortcuts work only if you bind them in the shortcut manager." (top of the guide)
   - F2: "click a room once to select it; click again on one of its surfaces to select that surface; Esc steps back up" (section 3.1)
   - Zoom: "The mouse wheel zooms, with or without Ctrl. Ctrl+middle drag also zooms." (section 8)
4. **AC4 table.** `docs/ACCEPTANCE.md`, "Phase 2 acceptance": rows P2-1 to P2-8 with test counts, tested at commit `9ff08ee`. Re-run at that commit (or newer main) and compare: `npm test` expects 142 files, 2240 tests passed. Chromium: `npx playwright test --project=chromium` expects 247 tests (246 passed + the timing test `perf.spec.ts:182` can fail under load; `npx playwright test --project=chromium e2e/perf.spec.ts` alone expects 5 passed). Firefox: `npm run e2e:firefox -- --workers=1` expects 246 passed, 1 failed (`clipboard.spec.ts:111`, sandbox only). CI run 49577077708 is green (247 and 247). `git rev-parse 9ff08ee^{tree} 265626b^{tree}` prints the same tree twice.
5. **Phase 1 unchanged.** `git diff origin/main -- docs/ACCEPTANCE.md` shows only added lines (no line starting with `-` other than the `---` header).
6. **Architect items (PR 53 comment 7740771910).** Check guide section 6.2: Outdoors-row demo; geometry can hide the Surface strip (B's walls from outside, wall of A from inside, overlay 5 mm out, depth tested, probe checks Surface and Outdoors rectangles); clears on pointer leave, selection change, room edit, undo or redo; Project settings change and its undo keep it; the tester spec counts cyan pixels for the Outdoors row (no "no pixel test" line). Section 3.5: Snap selection to grid does not depend on click order. Section 4: face order is described as it is, and O-P2-6 asks the owner.
7. **Walk the new sections in Chromium.** Run `npm run build && npm run preview`, open http://localhost:4173 and follow sections 3.1, 3.3, 3.4, 3.5, 6.1, 6.2 and 8.1 as written (O6 case: A 12x9x9 ft at the origin, B 12x6x9 ft with y from 6 to 12 ft, against A's +x wall). Expected: the numbers and behaviour in the guide. Sections 3.1 also states that importing a Phase 1 keymap with `Esc` on "Clear selection" shows a conflict and keeps Save off until you remove one `Esc`; check with a file that contains `{"format":"keymap","version":1,"overrides":{"selection.clear":["Escape"]}}` (or a real Phase 1 export).
8. **Lint.** `npm run lint` passes (prettier). `npm run typecheck` passes.

## Edge cases

- The checklist O-P2-1 to O-P2-8 and the empty "Owner walk" table are present in `docs/ACCEPTANCE.md`. The developer must not have filled the table in.
- The README mentions Phase 2 in one paragraph and has no compass word.
- `docs/tasks/t_51031392/*.png` and `docs/tasks/t_ec85122e/*.png` are untouched in the diff (`git diff origin/main --stat` lists 3 existing docs plus `docs/tasks/t_4f9f58d8`).

## Full suite

`npm test` expects 142 files, 2240 tests passed. A local e2e run rewrites tracked PNGs under `docs/tasks/t_51031392/` and `docs/tasks/t_ec85122e/`; run `git checkout docs/tasks` afterwards.
