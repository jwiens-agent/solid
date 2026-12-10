# T25 — Open asks before discarding unsaved changes: test handoff

Branch `feat/t25-open-confirm`, off main aa83e85. Card t_488bb581. Spec: SPEC R6.2, PLAN §3.8, D41, T25.

## Setup

```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_488bb581
git checkout feat/t25-open-confirm
npm ci
export TMPDIR=$HOME/scratch/<your-card-id>   # mkdir -p it first
```

## Full suites

- `npm run typecheck && npm run lint` — clean.
- `npm test` — expect **95 files, 1621 tests passed**.
- `npm run e2e:chromium` — expect 127 passed. `npm run e2e:firefox` — expect 127 passed.
  (The draw spec in Firefox, `e2e/draw.spec.ts:183`, failed once with a null cursor in a full run and
  passed on rerun; it is a T11 file that T25 does not touch.)
- If port 4173 is in use (a stale preview from another project was running here), the e2e web
  server cannot start. Use a temporary copy of `playwright.config.ts` with another port, and delete it.
- TEST_REPORT must list the browser versions (§3.7: Playwright 1.65.2, Chromium 159.0.8154.6,
  Firefox 159.0 in the developer run) and link the `ci` run on the final head.

## Unit cases (`src/features/file/commands.test.ts`, describe "file.open over unsaved changes")

| Case | Input | Expected | AC |
| --- | --- | --- | --- |
| declined | dirty project, `file.open {text: good}`, confirm returns false | `ran: true`; confirm called once with `Discard the changes to the current project?`; project, selection, undo, dirty unchanged; no notify | AC1 |
| accepted | same, confirm true | file loaded, selection empty, no undo, clean, notify `Opened project` | AC1 |
| discard true | dirty, `{text, discard: true}` | no confirm, loads | AC1 |
| saved project | clean, open twice | no confirm | AC1 |
| bad file | dirty, `{text:'nope'}` | error notified, no confirm | AC1 |
| `discard: 'yes'` | `{text, discard:'yes'}` | `bad-args` | AC1 |
| chooser order | dirty, picker pending | no confirm until the file is chosen and read; then one confirm | AC2 |
| chooser decline | dirty, confirm false | project unchanged, no notify | AC2 |
| cancelled chooser / unreadable file | dirty | no confirm | AC2 |

## e2e cases (both browsers)

- `e2e/file.tester.spec.ts` "T25 AC3 … Accept": unsaved edit, Ctrl+O, choose a file with extra keys and
  `northAngle: -30`: exactly one dialog with the exact text; accepting opens it; north angle 330; "Opened project".
- "T25 AC3 … dismissing": draws a room, Undo available; dismiss; project equals before, room still there, Undo still available, no "Opened project"; Ctrl+Z then removes the room (the history survived).
- "T25 AC4": a new project, a just-opened project and a changed-then-saved project open with no dialog.
- "T25: a bad file or a cancelled chooser asks nothing" with unsaved changes.
- `e2e/file.spec.ts` AC2: opening over an unsaved drawn room shows the one question (accepted) and then
  the saved project, no undo.
- AC5: all other existing unit and e2e tests pass (the ones that opened over changes now pass `discard: true`).

## Edge cases to try by hand

- Cancel the native file chooser with unsaved changes: no question.
- Open a broken file over unsaved changes: error message, no question.
- Mutation: remove the `isDirty()` check in `openText` — unit and e2e tests must fail.
