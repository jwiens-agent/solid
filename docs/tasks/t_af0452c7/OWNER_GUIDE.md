# T5: keymap DOM adapter, recorder, storage and docs

## What changed and why

The `@solid/keymap` package could already parse shortcuts, hold a binding table and match key presses. T5 finishes it so another project can use it alone:

- **DOM adapter** (`attachKeymap`): listens to `keydown`, ignores typing in text fields and IME input, lets Esc leave a field, can be switched off (for modal dialogs), and tells the browser to leave matched keys alone.
- **Recorder** (`createRecorder`): the logic behind a "press the shortcut you want" box.
- **Storage** (`serializeOverrides`, `parseOverrides`, `createLocalStorageStore`): saves only the user's changes as JSON. Bad, missing or old data and a broken `localStorage` never crash it. It falls back to defaults and says why.
- **README** with install steps, a 20-line example, the rules, contexts, gestures, the JSON format and an API reference. Every code example in it is run by a test, so it cannot go stale.
- **`examples/vanilla.html`**: a plain page that uses the built package.

## Run it on the Mac

```sh
cd /Users/jwiens/hermes-workspace/repos/solid   # the checkout root (where the root package.json is)
npm test -w @solid/keymap      # package tests
npx vitest run                 # everything
npm run check:keymap           # packs the package and imports it from a clean project
```

To see it in a browser:

```sh
npm run build -w @solid/keymap
cd packages/keymap && python3 -m http.server 8080
```

Open <http://localhost:8080/examples/vanilla.html>.

## Manual checks

1. Press **Ctrl+Z**: the status line says `run edit.undo (Ctrl+z)`.
2. Press **s**, then **r**: `pending: s ...`, then `run view.front (s r)`.
3. Press **s**, then **x**: `ended: no-match`. Press **s**, then **Esc**: `ended: cancelled`.
4. Click the text box and type; press Delete. Nothing is logged. Press Esc: the box loses focus.
5. Open the README on GitHub: check the examples read well and each export has its own heading under "API reference".

## Files worth reading, in order

1. `packages/keymap/src/dom.ts`: the adapter, about 250 lines. The `listener` (keydown) and `onFocusIn` functions, plus the shadow-root observing, are the behaviour.
2. `packages/keymap/src/recorder.ts`: the shortcut-capture state machine.
3. `packages/keymap/src/storage.ts`: JSON format, the checks and error messages, and the localStorage store.
4. `packages/keymap/src/index.ts`: what is exported.
5. `packages/keymap/README.md`: the user-facing docs.
6. `packages/keymap/test/readme.test.ts`: how the README is kept honest.
7. `packages/keymap/test/dom.test.ts`, `recorder.test.ts`, `storage.test.ts`.

## Decisions to know

- Esc with a combo pending is handled by the matcher. Esc in a text field only blurs the field.
- If focus enters a field while a combo is half typed, the adapter cancels it and `onEnd` says `cancelled`. Opening a dialog is different: the caller cancels through its own `matcher.cancel()`, which does not call the adapter's `onEnd`, so the caller clears its own indicator. (T8 will do this.)
- Round 2: editable checks look through open shadow roots (the focused element, the host of each root on the path, and `event.target`). The adapter also listens for `focusin` on every open shadow root inside the attach target that it has seen an event from, so focus moves inside a root cancel a pending combo. Closed roots cannot be observed; those components call `matcher.cancel()` themselves.
- Round 4: the adapter observes only open shadow roots inside the attach target, and checks this again each time focus moves in an observed root. A root whose host has left the target is dropped and cannot cancel; it is observed again when an event passes through the target. Closed roots still cannot be observed; those components call `matcher.cancel()` themselves.
- Round 5: with `window` or `document` as the attach target, every open shadow root on the event path is observed (the target is not searched for in the path). With an element target, a move that stops at an already observed root also registers the roots inside it. A nested-root focus move now cancels a pending combo for `window` and `document` attachment.
- The recorder treats a plain Esc as "cancel", so Esc itself cannot be recorded as a shortcut (`Shift+Escape` can). The shortcut manager (T16) should offer a reset for rows whose default is Esc.
- Storage returns results (`{ ok: false, message }`, `read().reason`) instead of throwing, so the app can show a message.

## Known limits and not tested

- I could not run Firefox or Chromium in my environment, so `vanilla.html` and the shadow-root cases were only run in jsdom. The owner did the real browser check of `vanilla.html` (acceptance criterion 6); the tester re-runs the two round-2 shadow-root cases (1(a), 2(a)) in Chromium as well as jsdom.
- `jsdom` does not implement `isContentEditable`, so `contenteditable` is detected through the attribute (and its ancestors). Real browsers also report `isContentEditable`, which the adapter checks first.
- `README` has one install route, the tarball (`npm ci`, build, `npm pack`, `npm install <path>/solid-keymap-0.0.0.tgz`). The `npm install github:...` route was removed in round 1: npm cannot install a package from a subfolder of a Git repo.
- Round 1 also: `range` and `radio` inputs count as editable (arrow keys belong to them); `attachKeymap` listens to `focusin` and cancels a pending combo when focus enters an editable element; it sees through open shadow roots; storage error messages can no longer throw. When shortcuts are switched off (for example a dialog opens), the caller calls `matcher.cancel()` itself and clears its own pending indicator, because that call does not reach the adapter's `onEnd`; the adapter also cancels on the next keydown while disabled. T8's dispatcher doing that on dialog open is carried forward to T8.
- AC6 (real-browser run of `vanilla.html`) was done by the owner and is recorded in `TEST_REPORT.md`.
- Outside `packages/keymap`: `package-lock.json` (one line for the new devDependency) and one expectation in `src/round1.tester.test.ts` (the devDependency list now includes `jsdom`).

Kanban card: t_af0452c7
