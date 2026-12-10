# T15a test handoff: clipboard core

Branch `feat/t15a-clipboard`. No previews (T15b). The root README is not changed (PLAN rule A: T19 only).

## Setup
```
npm ci
npx playwright install chromium firefox   # if not installed
```
Port 4173 may be taken by another card's preview server. If so, make an untracked copy of
`playwright.config.ts` with another port (both `--port` and the two URLs) and pass it with `-c`.

## Commands
- Full unit suite: `npx vitest run` — expect 94 test files and 1597 tests, all passing (includes the 3 new files).
- Also: `npx tsc -b`, `npx eslint .`, `npx prettier --check .`, `npm run build` — all clean.
- e2e: `npm run e2e:chromium` and `npm run e2e:firefox` — `e2e/clipboard.spec.ts` has 7 tests; all pass in both.

## Test cases (all automated; the ones to re-check by hand are marked)
| AC | Where | What / expected |
| --- | --- | --- |
| 1 | `src/clipboard/format.test.ts` | `serializePayload`→`parsePayload` round-trips a two-room payload with overrides. Wrong format → "not solid clipboard data (wrong format)". `version: 2` → message contains "made by a newer version of solid". Bad room → "room 2: width must be greater than zero". Payload is a copy by value. |
| 2 | `src/clipboard/pipeline.test.ts` | Test-only strategy places through `beginPaste`; interactive test strategy sets mode `pastePreview`, no undo step, no new room. `commitPaste` = one undo step; new ids; "A copy" names; overrides kept; offset applied; new rooms selected. |
| 3 | e2e AC3 | For copy, cut, paste, delete, undo, redo: keyboard path and toolbar path give the same `project` and `clipboard` (ids ignored). |
| 4 | e2e AC4 | Copy + Ctrl+V: same x, y, base, width, depth, height; selected; one Ctrl+Z removes it. Cut + Ctrl+V puts it back in place. |
| 5 | e2e AC5 | Cut, undo: same id back. Delete, undo, redo: gone again. |
| 6 | e2e AC6 + `commands.test.ts` | Only a surface selected: Ctrl+C, Ctrl+X, Delete show "not available" (run events `ran:false, reason:'disabled'`), rooms and clipboard unchanged. |
| 7 | e2e AC7 | Backspace deletes. After `s` (pending combo) Backspace edits the combo and deletes nothing. |
| 8 | e2e AC8 | Two rooms, B on part of A's east wall: delete B → A's east wall outdoors; undo → same wall back; cut B + Ctrl+V → pasted room has a new id and the same partner/overlap; `violations` empty after each step. |
| 9 | e2e AC9 + `commands.test.ts` | Room A + Shift-clicked wall of B: Ctrl+C, Ctrl+V adds one room ("A copy"). Delete: A gone, B unchanged, selection is only B's wall; undo brings A back. |

## Edge cases to try
- Paste with an empty clipboard: disabled ("not available"), nothing changes.
- Cut with a mixed selection: selection keeps only items of rooms that remain.
- Commands blocked in `pastePreview` mode (unit test: reason `mode`).
- Run `edit.paste` through `__solid.run` twice: two copies, each one undo step.
- `parsePayload` with `rooms: []` → "the clipboard has no rooms".
