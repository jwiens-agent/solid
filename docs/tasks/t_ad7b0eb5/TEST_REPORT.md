# T15a test report

Reviewed commit 7dc87e7 (PR #29). Tester files: `src/clipboard/t15a.tester.test.ts` (16 unit cases),
`e2e/clipboard.tester.spec.ts` (3 e2e cases).

## Cases
| Case | Result |
| --- | --- |
| AC1 format: non-objects/wrong format, bad versions (0, -1, 1.5, "1", null, 3), empty rooms, invalid room, bad bounds, bounds across rooms, by-value copy | pass |
| AC2/4 multi-room paste keeps relative geometry, new ids, "copy" names, one undo step, redo | pass |
| Paste twice: two copies, two undo steps | pass |
| Clipboard is by value after source deleted | pass |
| AC9/D38 mixed selection: copy rooms only; cut removes room, wall of other room stays selected; undo | pass |
| Delete several rooms one undo step, selection emptied; surfaces of deleted room dropped | pass |
| AC6 empty/surface-only selection: copy/cut/delete `ran:false, reason:'disabled'`, nothing changed | pass |
| Stale room id ignored; commands refused in pastePreview; default keys | pass |
| e2e toolbar copy + paste in place, undo/redo via keys | pass (Chromium) |
| e2e paste with empty clipboard changes nothing | pass (Chromium) |
| e2e Ctrl+X then Ctrl+V restores in place with new id | pass (Chromium) |
| Developer's e2e/clipboard.spec.ts (AC3-AC9, 7 tests) | pass (Chromium) |

## Commands
- `npx vitest run src/clipboard/t15a.tester.test.ts`: 16 passed.
- `npx vitest run`: full suite passes (95 files incl. mine; one more file than the developer's 94 because of my unit file).
- `npx tsc -b`, `npx eslint .`, `npx prettier --check .`: clean.
- `npx playwright test --project=chromium e2e/clipboard` (alternate port 4199 via an untracked config; TMPDIR under home because /tmp was full): 10 passed.
- Firefox could not launch in my sandbox (no usable display, user-namespace EPERM; the developer's spec fails the same way there). Firefox is verified by CI only.

## Criteria coverage
AC1-AC9 each covered (handoff table plus tester cases). No uncovered criteria. D37: no command awaits, so nothing to test.

## Handoff notes
Nothing wrong or unclear. Counts and file locations match.

## Exact-head CI and browsers (added in T15b follow-up)
T15a's merged head f598a88: `ci` run 48490174585 completed successfully
(https://github.com/jwiens-agent/solid/actions/runs/48490174585). Browsers in that run: Firefox 159.0
(Playwright firefox v1572) and Chrome 158.0.8127.88.
