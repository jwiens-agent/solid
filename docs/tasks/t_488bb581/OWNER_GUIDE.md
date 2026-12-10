# T25 — Open asks before discarding unsaved changes

Kanban card: t_488bb581

## What changed and why

Open used to replace your project without asking, even with unsaved changes. Now, once you have chosen
a good file, Open asks "Discard the changes to the current project?" if the project has unsaved
changes. OK loads the file; Cancel changes nothing and shows no message. It behaves like New (owner decision Q18).
A broken file shows its error and asks nothing. `file.open` takes an optional `discard: true` to skip the question.

## Run it

```
npm ci && npm run build && npx vite preview --port 4173
```

Open http://localhost:4173 and check:

1. Click the units toggle in the status bar (or draw a room) to make a change, then Ctrl+O and choose a project file. Expected: one question with the exact text. Cancel: nothing changes. Repeat and press OK: the file opens, "Opened project" shows, Undo is greyed out.
2. Open a file right after starting (no changes) or right after Save. Expected: no question.
3. Make a change, Ctrl+O, choose a text file that is not a project. Expected: the error in the status bar, no question.
4. Make a change, Ctrl+O, cancel the chooser. Expected: no question.

## Files worth reading, in order

1. `src/features/file/commands.ts` — `openText` asks after the file is checked; `file.open` parses `discard`.
2. `src/features/file/commands.test.ts` — unit cases for AC1 and AC2.
3. `e2e/file.tester.spec.ts` — the flipped test and the new dialog tests (AC3, AC4).
4. `e2e/file.spec.ts` — AC2 now expects the question; setup opens pass `discard: true`.

## Known limits

- The question is the browser's own dialog (`window.confirm`), as in New.
- README is not changed here (T19 documents it).
- Tested in Chromium and Firefox via Playwright, not by hand on the Mac.
