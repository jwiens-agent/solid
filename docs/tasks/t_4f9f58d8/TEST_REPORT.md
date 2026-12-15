# T37 test report (round 1): PASS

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
