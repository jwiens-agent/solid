# T5 test handoff: keymap DOM adapter, recorder, storage, README

Branch `feat/t5-keymap-dom`. Everything is in `packages/keymap/` (plus one line in `src/round1.tester.test.ts` and one line in `package-lock.json`, see "Other changes").

## Setup

```sh
cd <repo>            # the worktree of the branch
git checkout feat/t5-keymap-dom
npm ci
```

## Full suite

```sh
npm test -w @solid/keymap          # keymap package alone: all files pass, 0 failures
npx vitest run                     # whole repo: all pass
npx tsc -b && npx eslint . && npx prettier --check .   # clean
npm run check:keymap               # prints "check:keymap OK (no dependencies)"
```

Expected: no failures anywhere. Do not compare test counts; they change as tests are added.

## Package-only copy (A11)

Copy the package alone to a folder under your home (not `/tmp`) and run it with no repo around it:

```sh
mkdir -p ~/keymap-only && cd packages/keymap && tar --exclude=node_modules --exclude=dist -cf - . | tar -xf - -C ~/keymap-only
cd ~/keymap-only
sed -i 's|\.\./\.\./node_modules/\.tmp|./.tmp|' tsconfig.json     # (macOS: sed -i '' ...)
npm install && npx vitest run && npx tsc -p tsconfig.build.json --noEmit
```

Expected: install works, all tests pass, build type-checks. (`jsdom` is a devDependency of the package for this.)

## Test cases

Test files: `test/dom.test.ts`, `test/recorder.test.ts`, `test/storage.test.ts`, `test/readme.test.ts`.

### AC1 DOM adapter (jsdom, `test/dom.test.ts`)

| Case | Input | Expected |
| --- | --- | --- |
| Editable elements | keydown `Ctrl+Z`, `Delete`, `s` in `input` (text, search), `textarea`, `select`, `contenteditable` (`true` and empty value), `role=textbox`, a child of a contenteditable | no handler called, `defaultPrevented` false |
| contenteditable="false" inside a contenteditable | `Ctrl+Z` | runs (nearest attribute decides) |
| Not editable | `input` type checkbox, button, submit, reset, image, file, color; `<button>`; `<div>`; `null`; `document`; a string | `defaultIsEditable` false, `Ctrl+Z` runs |
| Arrow-key inputs (round 1) | focused `input` type range with `ArrowRight` bound; type radio with `ArrowDown` bound | nothing runs, `defaultPrevented` false |
| focusin cancels combo (round 1) | `s`, `focusin` on an input, `focusout`, `r` (no keydown in between) | nothing runs, `onEnd` got `cancelled` exactly once |
| Disabled then enabled (round 1) | `s`, `enabled()` false + `matcher.cancel()`, enabled again, `r` | nothing runs |
| focusin after detach (round 1) | `s`, detach, `focusin` on an input | `onEnd` not called, combo still pending |
| Shadow DOM (round 1) | input in an open shadow root, listener on `document`: `Ctrl+Z`, then `Escape` (events `composed`) | `Ctrl+Z` runs nothing and is not prevented; Esc blurs the inner input |
| Esc in an input | focus an input, keydown `Escape` on it | input loses focus, no handler called, event prevented |
| Esc with Shift in an input | `Shift+Escape` | input keeps focus |
| `enabled()` false | `Ctrl+Z`, `s` | nothing called, not prevented; true again: runs |
| Matched / unmatched | `Ctrl+Z` (bound) and `Ctrl+Alt+Shift+Z`, `ArrowLeft` (not bound) | bound: `onRun`, `defaultPrevented` true; unbound: nothing, `defaultPrevented` false |
| Combo | `s` then `r`; `s` then `x` | `onPending` then `onRun view.sr`; `onEnd no-match` and the `x` is prevented |
| IME | keydown with `isComposing: true`, and `keyCode: 229` | ignored, not prevented, and a pending combo is untouched |
| Pending combo vs field / disabled | press `s`, then a key in an input, or while `enabled()` is false | combo cancelled, `onEnd` gets `cancelled` once |
| Auto-repeat | `Delete` repeated; `s` then `r` with `repeat: true` | repeated Delete runs again; the repeat does not advance the combo |
| Detach | call the returned function (twice) | later keys do nothing; `removeEventListener` gets the same listener as `addEventListener` |
| Handler throws | `onRun` throws once | key was already prevented, the next key still runs |

### Round 2: shadow roots (`test/dom.test.ts`, jsdom AND Chromium)

Run in jsdom with `npx vitest run packages/keymap/test/dom.test.ts` (expect 0 failures). Then **re-run 1(a) and 2(a) in Chromium as well**, with a small page that uses the built `dist/index.js` (`npm run build -w @solid/keymap`) and an open shadow root:

| Case | Steps | Expected |
| --- | --- | --- |
| 1(a) editable host | Host `div role="textbox"`, open root with `div tabindex=0` (no role). Focus the inner div. Press `Ctrl+Z` (bound), then `Esc`. | Ctrl+Z runs nothing and is not prevented. Esc blurs the inner div. |
| 1(b) plain host | Host without a role, inner `button` focused, press `Ctrl+Z`. | The bound command runs. |
| 2(a) focus inside a root | Open root with `button1`, `input`, `button2`. Focus `button1`, press `s`, focus the input with `.focus()`, then `button2`, press `r`. No keydown between the focus moves. | Nothing runs. `onEnd` got `cancelled` exactly once (a later `no-match` end for the lone `r` is separate). |
| 2(b) focus before attach | Same as 2(a), but `button1` gets focus before `attachKeymap`. | Same result as 2(a). |
| 2(c) after detach | `s`, call detach, focus the input in the root. | `onEnd` not called, combo not cancelled. |
| 2(d) from outside | Focus something inside the root once, move focus outside, press `s` there, then focus the input inside the root. | `onEnd` gets `cancelled` exactly once, not twice. |
| Scope: shadow section | `attachKeymap(section)`, `section` inside an open root, with a sibling `input` next to it (outside the section). Focus a button in the section, press `s`, focus the sibling input, then focus another button in the section and press `r`. | No `onEnd` at the sibling focus; `r` completes the combo. Focusing an input *inside* the section instead cancels exactly once. |
| Scope: light DOM | `attachKeymap(el)`, press `s` on a button in `el`, focus an input outside `el`. | No `onEnd`. |
| Light-DOM textbox | Button inside a light-DOM `role="textbox"` div, press `Ctrl+Z`. | Runs (non-editable). |

**Chromium focus rules.** The page must have focus first, or `focusin` never fires. Manual: click the page before the steps. Automated (Playwright/CDP): enable focus emulation (`Emulation.setFocusEmulationEnabled`) and assert `document.hasFocus()` is `true` before the steps. When replaying the textbox-host fixture, create the root with `attachShadow({ mode: 'open', delegatesFocus: true })`.

**Package-only check (A11).** Nothing under `packages/keymap/test/` may read outside `packages/keymap/`. Run:

```
mkdir -p ~/scratch/t5-r3 && cd ~/scratch/t5-r3 && rm -rf pkg && mkdir pkg
git -C <worktree> archive HEAD packages/keymap | tar -x -C pkg
cd pkg/packages/keymap && npm install && npm run build && npm test
```

Expected: install, build and tests all succeed (no ENOENT). The OWNER_GUIDE/TEST_HANDOFF document checks run in the root project (`src/t5.tester.test.ts`).

### Round 4: root scope when a supplemental listener fires (`test/t5.round4.test.ts`, jsdom AND Chromium)

The adapter observes only open shadow roots inside the attach target, and checks this again each time focus moves in an observed root. A root whose host has left the target is dropped and does not cancel; it is observed again when an event path passes through the target.

- 2(a): attach to a `<section>` that holds a host with an open root (`button` and `input`). Focus the button (the root is observed), move the host out of the section, press `s` in the section, focus the input in the moved root. Expected: no `onEnd`. Then press `r` in the section: `onRun` once. **Please replay 2(a) in Chromium** (a small page with the built `dist/index.js`), not only in jsdom.
- 2(b): move the host back inside, focus the button, press `s`, focus the input: `onEnd` exactly once.
- 2(c): a nested open root whose host is inside another open root inside the section: a same-root button to input move cancels exactly once.
- The old source-text scan in `t5.round3.tester.test.ts` is gone; the package-only run (above) covers A11.

**Tester, before you pass this card:** run `npm run typecheck` after your own final commit, and do not pass the card until the `ci` check on the final exact head has completed successfully. (Last round passed with CI still running, and CI then failed on the tester's own test file.)

### AC2 Recorder (`test/recorder.test.ts`)

`Ctrl+Shift+z` -> done at once. `s`, `r`, `Enter` -> `s r`. `Backspace` edits (idle again when empty). `Escape` cancels. `ArrowUp` and `Shift+ArrowUp` complete at once. A first `Backspace` or `Enter` is a shortcut. `Shift+Escape` is a shortcut. After `s`, keys `ArrowUp`, `Ctrl+r`, `Shift+r`, `Tab` are refused with an `error` and the state stays. Null chords are ignored. After done/cancelled keys are ignored until `reset()`. Returned states and `keys()` are copies.

### AC3 Storage (`test/storage.test.ts`)

Round 1: a storage that throws `Object.create(null)` from `getItem`, `setItem` and `removeItem` makes `read`/`load`/`save`/`clear` return results (message `storage error`) and never throw.

### Install route (round 1)

README documents only the tarball. `readme.test.ts` fails on `npm install github:` or `git+` in a shell fence. Repeat by hand the clean-consumer check: `npm ci && npm run build -w @solid/keymap && npm pack -w @solid/keymap`, then in an empty folder under your home `npm init -y && npm install <path>/solid-keymap-0.0.0.tgz` and `node --input-type=module -e "import('@solid/keymap').then(m => console.log(typeof m.attachKeymap))"` prints `function`.

Round trip (including `[]` and `{}`), canonical text, and each rejection with its message: not JSON (`corrupt`), wrong or missing `format` (`format`), unknown, old, string or missing `version` (`version`), non-string shortcut and invalid shortcut (`invalid`, message names the command), overrides not an object, a value not a list, an empty id. `__proto__` and `constructor` stay plain command ids. `createLocalStorageStore` works on jsdom `localStorage`: missing -> `reason: 'missing'`; corrupt, wrong format, old version and invalid shortcuts all fall back to `{}`, say why and leave the stored text alone; a storage whose methods throw, whose `localStorage` getter throws, or that is missing -> `unavailable`, and `save`/`clear` return `{ ok: false, message }` without throwing; invalid input is not saved and the old value stays.

### AC4 README (`test/readme.test.ts`)

Every runtime export of `src/index.ts` has a heading `` ### `name` `` with text under it. The `BindingTable` entry mentions `opts.contexts`. Every `ts` block in the README is executed (types stripped, `@solid/keymap` mapped to `src/index.ts`), and the JSON example parses. `examples/vanilla.html` imports `../dist/index.js` and only names that exist, and its script is run in jsdom.

**Reviewer check (D34):** read the `BindingTable` entry of `README.md`: it must document `opts.contexts`, the order of the context lookup, and the two constructor errors. The "Binding table, contexts and conflicts" section must show a command with no default shortcut in a modal context and say the same keys twice in one context is a conflict.

### AC5 Standalone

`npm run check:keymap` passes. `packages/keymap/package.json` has no `dependencies` key.

### AC6 Manual (browser): `examples/vanilla.html`

1. `npm run build -w @solid/keymap`
2. `cd packages/keymap && python3 -m http.server 8080` (serve this folder so `../dist/index.js` resolves)
3. Open `http://localhost:8080/examples/vanilla.html` in Chromium, then Firefox.
4. Press `Ctrl+Z`: the status line shows `run edit.undo (Ctrl+z)` (Firefox/Chromium keep some Ctrl combos for themselves, but not this one on a page with focus).
5. Press `s`: `pending: s ...`. Then `r`: `run view.front (s r)`.
6. Press `s`, then `x`: `ended: no-match`. Press `s`, then `Esc`: `ended: cancelled`.
7. Click the text box and type `s r`, press `Delete`: nothing is logged. Press `Esc`: the box loses focus.

I could not run a real browser in my sandbox; this was only run in jsdom.

## Edge cases to try

- `attachKeymap` on an element instead of `document`; two attachments on one matcher.
- A recorder fed `Escape` first, then letters: stays cancelled.
- Corrupt `localStorage` value `{"format":"keymap","version":1,"overrides":{"a":["zzz+"]}}`: `read()` says `invalid`, names `a`.
- Mutation check: removing the `isComposing` check, the `enabled()` check, the blur, the detach, the version check or the checkbox exclusion makes tests fail (I ran each).

## Other changes outside `packages/keymap/src`

- `packages/keymap/package.json`: `jsdom` added as a devDependency (the package's own tests need it when copied alone). `package-lock.json`: one matching line.
- `src/round1.tester.test.ts`: the devDependency list now expects `jsdom` too.
- `packages/keymap/tsconfig.json`: `lib` gains `DOM` (tests only; `tsconfig.build.json` still has no DOM, so `src` cannot use DOM types by accident).

## Round 5 (final): nested open roots with `window` / `document` attachment

Automated: `packages/keymap/test/t5.round5.test.ts` (2 tests: `window` and `document`, no pre-observation) and the detach test in `t5.round4.tester.test.ts` (combo pending before detach, still pending after, no `onEnd`). Expected: all pass; the round-4 tests are unchanged and pass.

**Required, Chromium (real clicks and keys), against the built `packages/keymap/dist/index.js`** — run once with `attachKeymap(window, …)` and once with `attachKeymap(document, …)`, bindings `s r`, no pre-observation (attach, then do the steps; do not click inside the roots first):
1. Page: an outer open shadow root holding a `<button>` and an inner host; the inner open root holds a `<button>` and an `<input>`.
2. Click the outer button, press `s` (pending).
3. Click the inner button, then click the inner input.
4. Expected: exactly one `onEnd` with `reason: 'cancelled'`.
5. Click the outer button, press `r`. Expected: `onRun` is never called.
Each attachment must cancel exactly once and never run. Record both results in TEST_REPORT.

Full suite: `npm test -w @solid/keymap` (jsdom); expected 549 tests pass (547 + 2 new).
