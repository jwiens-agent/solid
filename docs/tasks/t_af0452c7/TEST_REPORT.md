# T5 TEST_REPORT (tester)

PR: https://github.com/jwiens-agent/solid/pull/15, branch `feat/t5-keymap-dom`, developer head 6f928f1.
New test file: `packages/keymap/test/t5.tester.test.ts` (independent of the developer's tests). No application code changed.

## Commands and results
- `npm test -w @solid/keymap`: all files pass, 0 failures (before and after adding my file).
- `npx vitest run` (whole repo): all pass.
- `npx tsc -b`, `npx eslint <my file>`, prettier on my file: clean.
- `TMPDIR=$HOME/tmpk-tester npm run check:keymap`: `check:keymap OK (no dependencies)`. (With the default /tmp it fails with ENOSPC: the sandbox /tmp is full. Environment problem, not code.)
- Mutation checks on `dom.ts`: removing the `isComposing` check makes my IME test fail; reverted.

## Cases (all pass)
| AC | Case | Result |
| --- | --- | --- |
| 1 | input/textarea/select swallow Ctrl+Z, not prevented | pass |
| 1 | contenteditable swallows; checkbox and button do not | pass |
| 1 | Esc in input blurs, prevented, nothing else runs | pass |
| 1 | `enabled()` false blocks all incl. Esc blur; true again runs | pass |
| 1 | unbound key (ArrowLeft) and bare Shift not prevented; bare Shift mid-combo keeps combo | pass |
| 1 | IME `isComposing` and `keyCode 229` ignored | pass |
| 1 | detach removes listener, twice is safe, element-scoped attach | pass |
| 1 | pending combo cancelled once when a field is hit | pass |
| 2 | Ctrl+Shift+z done at once; `s r Enter`; Backspace edits; Esc cancels and stays cancelled; ArrowUp done | pass |
| 2 | returned states, `keys()` and fed chords are copies; refused key keeps state with `error` | pass |
| 3 | round trip, input not mutated, reasons corrupt/format/version/invalid for 10 inputs, error names the command | pass |
| 3 | `__proto__` id is plain data, no pollution | pass |
| 3 | jsdom localStorage: missing, save/load, bad version and corrupt fall back and leave text, invalid save not stored, clear | pass |
| 3 | throwing storage, throwing `localStorage` getter, missing storage: no throw, `unavailable` | pass |
| 3 | loaded overrides are fresh copies | pass |
| 4 | every runtime export has a `### \`name\`` heading; `BindingTable` entry mentions contexts | pass |
| 5 | `check:keymap` OK; no `dependencies` in package.json | pass |

I also read the README BindingTable entry and the contexts section: `opts.contexts`, lookup order, both constructor errors, a no-default modal command and the same-keys-conflict rule are all there (D34 met).

## Not covered: AC6 (real Firefox and Chromium run of `examples/vanilla.html`)
I could not run it. My sandbox has no Firefox or Chromium, and the browser tool refuses localhost URLs ("private or internal address"). `dist/` builds fine and the page is only verified in jsdom (developer's test). A person must do the manual steps in TEST_HANDOFF.md (AC6) and record the result.

## Handoff notes
- Handoff says unbound keys give no prevent; true for named keys like ArrowLeft but a plain unbound letter (e.g. `q`) starts combo mode and ends `no-match`, which IS prevented (matcher rules, not new). Worth a README sentence.
- Canonical stored text lowercases letters (`Ctrl+z`), not `Ctrl+Z`.
- Shared `/tmp` full affects `npm run check:keymap`; use `TMPDIR`.
- CI: see PR checks below.
