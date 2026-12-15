# T37 test report

## Round 0: PASS

Head tested: 7b0dd6b (PR #54, draft). Fresh clone under ~/scratch, `npm ci`. Docs-only PR: CI is skipped by design (paths-ignore), so no run exists for this head. I added no spec.

| # | Case | Result |
|---|------|--------|
| 1 | AC1 `grep -niE '\b(north|south|east|west)\b' docs/OWNER_GUIDE.md README.md`: 4 hits, all in OWNER_GUIDE (lines 186, 255, 285, 286): Project settings change, file keeps north angle, North angle bullet, Site bullet. README: none | pass |
| 2 | AC2 `selection.stepUp` Esc, `selection.snapToGrid` Ctrl+Shift+G (Control on Mac), `view.toggleProjection` Ctrl+Shift+O (Control on Mac) match defaultKeys in src/features/{selection,gridSnap,view}/commands.ts; `selection.pick` only as internal | pass |
| 3 | AC3 F1, F2 and zoom sentences: `grep -cF` = 1 each | pass |
| 4 | AC4 numbers: unit 142 files / 2240 passed; Chromium 247/247 (2 workers, 2.0m); Firefox `--workers=1` 246 passed, 1 failed `clipboard.spec.ts:111` (sandbox-only, as in Phase 1). `git rev-parse 9ff08ee^{tree} 265626b^{tree}` identical (c7dec22f...). CI run 49577077708 completed success on 265626b | pass |
| 5 | Phase 1 ACCEPTANCE unchanged: `git diff origin/main -- docs/ACCEPTANCE.md` has no `-` lines except the header | pass |
| 6 | Architect carry-forward items 1-5 (hover section, Outdoors demo, hidden Surface strip, settings change keeps / room edit-undo-redo clears, cyan-pixel wording, hover checklist in Firefox+Chrome both projections O-P2-5, T30 conflict and "has no key" wording, T31 face order + O-P2-6 question, T32 F1 click-order and 4.0004 m, T33 (AC5/AC6 evidence mapping: missing in round 0, fixed in round 1), T34 `v t`, T35 room-first and largest-remainder): all present in guide 3.1-3.5, 4, 6.1, 6.2, 8 and ACCEPTANCE | pass |
| 7 | Guide walk: sections 3.1, 3.3-3.5, 6.1, 6.2, 8.1 are exercised by the existing Chromium specs (room-first, saved-shortcut, gridSnap, parts, parts-hover with cyan pixel count, ortho), all green in the full Chromium run. I did not hand-click the sections or add a spec | pass (by existing specs) |
| 8 | `npm run lint`, `npm run typecheck` | pass |
| 9 | Owner walk table empty; O-P2-1..8 present | pass |

Commands: `npx vitest run`; `npx playwright test --project=chromium`; `npm run e2e:firefox -- --workers=1`; the greps above.

Uncovered criteria: AC5 is the owner's Mac walk, open by design.

Handoff notes: it says perf.spec.ts:182 may fail under load; it passed in my full Chromium run. Otherwise accurate. The local e2e run rewrote tracked PNGs in the scratch clone only.

## Round 1 (fix round, docs only): PASS

Head tested: 702a1bf (developer). Fresh clone under ~/scratch, `npm ci`, `npm run build`, Chromium via Playwright on the built app. I added no spec to the repo; the O6 walk used a throwaway spec in scratch that was not committed.

| # | Case | Result |
|---|------|--------|
| R1 | Architect item 1: P2-4 row now maps T33 AC5 to `ortho.spec.ts` and the tester specs (incl. projection not in the project file), T33 AC6 to sandbox-measured T18 50-room timings (drag, nudge, ghost) in both projections, not CI, `perf.spec.ts` perspective only, cites PR 48 comment 7726265985; `ortho.spec.ts:459` marked a separate check. TEST_REPORT row 6 says "missing in round 0, fixed in round 1" | pass |
| R2 | Item 2, O6 steps as written, in the built app: A 12x9x9 ft, B 12x6x9 ft (y 6 to 12 ft) against A's +x wall, IP units, no C. In Top (`v t`): first click selects Room 1, second click selects "Room 1 · Roof 1" (the old text was wrong, the new warning is right). Select A, then click "Wall 2" in A's surface list: title "Surface: Room 1 · Wall 2", parts "Surface — Room 2 · Wall 4: 27.00 ft²", "Outdoors: 54.00 ft²", Total 81.00 ft², partner "Room 2 · Wall 4" | pass |
| R3 | Item 2 alternative: `v r`, click A, click the visible wall: "Surface: Room 1 · Wall 2", same rows 27.00 / 54.00, Total 81.00 ft² | pass |
| R4 | Item 3: counts line attributes developer full run 246 passed / 1 failed (`perf.spec.ts:182`), perf alone 5/5 (did not run the other 242), tester clean full run 247 of 247 | pass |
| R5 | Item 4: TEST_HANDOFF Import fixture is `{"format":"keymap","version":1,"overrides":{"selection.clear":["Escape"]}}` (or a real Phase 1 export) | pass |
| R6 | AC1 grep `grep -niE '\b(north|south|east|west)\b' docs/OWNER_GUIDE.md README.md`: 4 hits (186, 255, 285, 286), same as round 0, all site or north-angle lines; README none | pass |
| R7 | Phase 1 ACCEPTANCE: main 9ff08ee `docs/ACCEPTANCE.md` (18978 bytes) is a byte-for-byte prefix of the PR file (`head -c 18978 | cmp`) | pass |
| R8 | Diff vs main is Markdown only (6 .md files); since 950095e only 4 .md files changed; no `[skip ci]`, no empty commit; owner-walk table untouched | pass |

CI: docs-only, skipped by design (paths-ignore); no run exists for this head, as in round 0.

Note (not a failure): the guide lists C as optional. If C is drawn on A before the walk, a click on A in the Top view hits C's roof and selects Room 3, so the Inspector path then shows C's wall (81.00 Outdoors). The guide draws C last, so the steps work as written. Suggest: draw C only after the Wall 2 check.

## Round 2 (fix round, docs only): PASS

Head tested: 0c4b70f (developer). Fresh clone under ~/scratch, `npm ci`, `npm run build`, Chromium via Playwright on the built app (IP units). I added no spec to the repo; the walk used a throwaway spec in scratch that was not committed. Rooms were created with `room.drawBox` (A 12x9x9 ft at the origin, B 12x6x9 ft at x 12, y 6; later C 12x9x9 ft at base 9 ft). Clicks, keys (`v r`, `v t`, Ctrl+Shift+O) and hover were real.

| # | Case | Result |
|---|------|--------|
| S1 | 6.1, A and B only, `v r` then click A's visible wall: title "Surface: Room 1 · Wall 2" (after a room click first, then the surface click). Parts "Surface — Room 2 · Wall 4: 27.00 ft²", "Outdoors: 54.00 ft²", "Total: 81.00 ft²". Partners "Room 2 · Wall 4 — 3' × 9' · 27.00 ft² partial" | pass |
| S2 | 6.1 alternative: Top view, click A (selects Room 1), pick Wall 2 in A's surface list: same title and rows, 27.00 / 54.00 / 81.00 | pass |
| S3 | 6.2: with Wall 2 selected, hover the Outdoors row ("Outdoors: 54.00 ft²"): `partHighlight` probe gives x = 3.6576 m, y 0 to 1.8288 m (6 ft), z 0 to 2.7432 m (9 ft), in perspective and in orthographic (after Ctrl+Shift+O) | pass |
| S4 | Optional C step: after C is drawn, a Top click on A's footprint selects Room 3 (C), as the guide says. C's floor ("Surface: Room 3 · Floor 1") shows one part, "Surface — Room 1 · Ceiling 1: 108.00 ft²", Total 108.00 ft² | pass |
| S5 | `v r`, click A's lower wall: the first click selects Room 1 (A), the next selects Wall 2. Then "Floor 1" in A's surface list: Boundary Ground, one part "Ground: 108.00 ft²", Total 108.00 ft² | pass |
| S6 | 6.2 still follows 6.1: the Outdoors demo runs on the Wall 2 selection from the Wall 2 check, before C exists | pass |
| S7 | Item 2: TEST_REPORT.md line 1 is "# T37 test report"; first section is "## Round 0: PASS" | pass |
| S8 | Item 3: PR #54 body AC4 bullet matches ACCEPTANCE.md:144 (developer full run 246 passed + 1 failed `perf.spec.ts:182` timing; perf alone 5 of 5; tester clean full run 247 of 247). PR is still a draft | pass |
| S9 | Phase 1 ACCEPTANCE: `head -c 18978` of the PR file equals main's `docs/ACCEPTANCE.md` (`cmp`) | pass |
| S10 | Diff vs main is Markdown only; since c4a21e1 only OWNER_GUIDE.md and TEST_REPORT.md changed; no `[skip ci]`; owner-walk table untouched | pass |

CI: docs-only, skipped by design (paths-ignore); no run exists for this head.

Note (not a failure): "click A's lower wall" takes two clicks in the room-first rule (the first selects Room 1, the second Wall 2). Section 6.1's intro already says to select the room first, so the guide is consistent.
