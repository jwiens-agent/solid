# T15a: Clipboard core (owner guide)

## What changed and why
Copy, cut, paste and delete now work on rooms. They go through one paste pipeline
(`src/clipboard`) that T15b will extend with paste-at-cursor and paste-adjacent. The clipboard has a
versioned format, checked when copied, so bad data is refused with a clear message. Paste here is
"in place" (exactly on the originals). With a mix of rooms and surfaces selected, these commands act
on the rooms only; with only surfaces selected they are not available. After a cut or delete the
removed rooms leave the selection.

## Try it
```
npm ci && npm run dev
```
1. Draw a box (`b`), press `s r` to select the room, `Ctrl+C`, `Ctrl+V`: a copy sits exactly on the original and is selected. `Ctrl+Z` removes it.
2. `Ctrl+X` removes the room (one undo step); `Ctrl+V` puts it back in place; `Ctrl+Z` undoes.
3. `Delete` or `Backspace` removes the selected room. The toolbar has Copy, Cut, Paste and Delete buttons with the same effect.
4. Click only a wall, press `Delete`: the status bar says "not available" and nothing changes.
5. Type `s`, then `Backspace`: the pending combo is cleared and no room is deleted.

## Files worth reading, in order
1. `src/clipboard/format.ts` — makePayload, serializePayload, parsePayload (uses `validateRoom`).
2. `src/clipboard/pipeline.ts` — strategies, `beginPaste` (place now or enter preview), `commitPaste` (the only way rooms get added).
3. `src/clipboard/strategies/inPlace.ts` — offset zero.
4. `src/features/clipboard/commands.ts` — the four commands and the D38 room-only rule.
5. `e2e/clipboard.spec.ts` — the real-keyboard checks (Chromium and Firefox).
6. The three `*.test.ts` files beside the code.

## Known limits
- No paste preview, paste at cursor or paste adjacent (T15b). The pipeline already handles previews and is tested with a test-only strategy.
- The clipboard lives inside the app, not the system clipboard, so nothing is shared between tabs.
- None of these commands awaits, so the D37 "second half goes back through `registry.run`" rule did not apply.
- The root README is untouched (T19 owns it).
- Port 4173 was busy in my sandbox; I ran e2e on another port through a temporary config (not committed).
