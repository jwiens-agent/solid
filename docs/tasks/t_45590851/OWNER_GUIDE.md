# T19 owner guide: running the Phase 1 acceptance walk

## What changed

Four documents, no code. The README now lists every document and the two interface notes. `docs/OWNER_GUIDE.md` explains every feature, key and gesture. `docs/ACCEPTANCE.md` lists A1 to A14 with the tests behind each row and the results. The keymap README gained a note on gestures.

## What to look at first

`docs/ACCEPTANCE.md` section 1. It says exactly which commit the numbers are for (`6fcf9fa`). One result is not clean: Firefox in the sandbox failed `e2e/clipboard.spec.ts` AC3 every time, because the sandbox killed the browser. It passed in CI on the branches before the merge. Please run that test on your Mac (O1 and O2 cover the same ground by hand).

## How to run the walk on the Mac

1. `cd` to the repo, `git pull`, `npm ci`, `npm run dev`. Open the printed address in Firefox, then repeat in Chrome.
2. Open `docs/ACCEPTANCE.md` section 4. Go through O1 to O11 in order.
3. For each item, tick the box (change `[ ]` to `[x]`) only if it works. Write what you saw after "Firefox:" and "Chrome:". If something is wrong, write what you did, what you expected and what happened.
4. Item O1 uses `e2e/fixtures/rooms-50.solid.json`: open it with `Ctrl+O`. Judge orbit and pan smoothness yourself (owner decision B).
5. Item O11 is the one to watch in Firefox: hold the mouse still during a paste ghost and see whether it flickers or vanishes.
6. Send the filled-in section 4 back (a copy of the file, or a comment on the PR).

I did not tick any box.

## Files worth reading, in order

1. `docs/ACCEPTANCE.md`: results, table, checklist.
2. `docs/OWNER_GUIDE.md`: how the app works, with the default keys and gestures.
3. `README.md`: install, run, test.
4. `packages/keymap/README.md`: the gesture section.

## Known limits

- The Firefox sandbox failure above.
- No CI run exists for the merged head `6fcf9fa`, because CI runs on pull requests only. Two PR runs cover it.
- Nothing in the manual checklist was tested by me.
- Limits of the app are in `docs/OWNER_GUIDE.md` section 17.
