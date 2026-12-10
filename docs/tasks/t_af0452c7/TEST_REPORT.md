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

## AC6: real Firefox and Chromium run of `examples/vanilla.html`
PASS (owner-run, Chromium and Firefox, 2026-12-09). The owner (raymaker27) ran the manual steps in TEST_HANDOFF.md and reported pass (card comment). I did not run it: my sandbox has no browser and the browser tool refuses localhost URLs. All acceptance criteria are now covered.

## Handoff notes
- Handoff says unbound keys give no prevent; true for named keys like ArrowLeft but a plain unbound letter (e.g. `q`) starts combo mode and ends `no-match`, which IS prevented (matcher rules, not new). Worth a README sentence.
- Canonical stored text lowercases letters (`Ctrl+z`), not `Ctrl+Z`.
- Shared `/tmp` full affects `npm run check:keymap`; use `TMPDIR`.
- CI: see PR checks below.

## Round 1 (head c47200f)

New tests: `packages/keymap/test/t5.round1.tester.test.ts` (22 cases, all pass).

| Case | Result |
| --- | --- |
| range + ArrowRight bound: nothing runs, not prevented | pass |
| radio + ArrowDown bound: nothing runs, not prevented | pass |
| button, checkbox, submit, reset, image, file, color stay non-editable (ArrowRight runs, prevented) | pass (7) |
| (a) `s`, focusin input, focusout, `r`: nothing runs, `onEnd` cancelled exactly once | pass |
| focusin on a button keeps the combo (control) | pass |
| (b) `s`, disabled + `matcher.cancel()`, enabled, `r`: nothing runs | pass |
| disabled with a pending combo: next keydown cancels once | pass |
| (c) after detach, focusin does nothing, combo still pending | pass |
| detach removes both `keydown` and `focusin` listeners; return type is a function | pass |
| shadow DOM, listener on document: Ctrl+Z in inner input runs nothing, not prevented; Esc blurs it | pass |
| focusin from inside a shadow root cancels a pending combo | pass |
| Ctrl+Z outside a shadow input still runs (control) | pass |
| storage throwing `Object.create(null)`: read/load/save/clear return, message `storage error` | pass |
| ordinary Error keeps its message | pass |
| README: tarball-only, no `npm install github:` or `git+` in shell fences, subfolder reason, unbound-key sentence, `matcher.cancel()` contract | pass |
| no `dependencies` in package.json (A11) | pass |

Clean-consumer check: `npm run build -w @solid/keymap`, `npm pack -w @solid/keymap`, then in an empty folder `npm init -y && npm install <path>/solid-keymap-0.0.0.tgz`; an ESM file that imports `@solid/keymap` prints `function` for `attachKeymap`. Pass.

Commands (TMPDIR under $HOME): `npm test -w @solid/keymap` (21 files, 487 pass, before my file), `npx vitest run` (32 files pass), `npx tsc -b`, `npx eslint .`, `npx prettier --check .`, `npm run check:keymap` (OK).

Uncovered criteria: none. Handoff: clear and correct.

## Round 2 (head e8b6689)

New tests: `packages/keymap/test/t5.round2.tester.test.ts` (18 cases, all pass in jsdom).

| Case | Result |
| --- | --- |
| 1(a) role=textbox shadow host, inner div no role: Ctrl+Z inert and not prevented; Esc blurs inner | pass |
| 1(b) plain host, inner button: Ctrl+Z runs | pass |
| Inner native input in open root stays editable | pass |
| Button in light-DOM role=textbox: Ctrl+Z runs | pass |
| Nested roots with editable outer host: inert | pass |
| Custom `isEditable` is called with the host | pass |
| 2(a) s, focus input, focus button2, r: nothing runs, `cancelled` once | pass |
| 2(b) first focus into root before attach: same | pass |
| 2(c) after detach, focus moves do nothing, combo still pending | pass |
| 2(c) detach removes `focusin` from every observed root | pass |
| Root listener added at most once despite many events | pass |
| 2(d) entering root from outside: `cancelled` once, not twice | pass |
| Detach idempotent | pass |
| README: open roots / closed roots / `matcher.cancel()`; API entry names `focusin` and `removeEventListener` | pass (2 cases, wording checks only) |
| OWNER_GUIDE mentions onEnd and `matcher.cancel()`, no "tester runs AC6"; TEST_HANDOFF mentions Chromium; no `dependencies` | pass (3 cases) |

Mutation check: with the root `addEventListener('focusin', ...)` line removed from `dom.ts` (reverted afterwards), 2(a) and 2(b) fail as expected.

### Chromium (1(a), 1(b), 2(a)-(d))
Run in Chromium 159 via a browser session. I could not load files into that browser, so I pasted the adapter functions verbatim from the esbuild bundle of the built `dist` (`P`, editable helpers) and used a small stub matcher (the real matcher was not loaded). Events were synthetic `KeyboardEvent`s; focus moves were real `.focus()`.
All pass: 1(a) Ctrl+Z not run and not prevented, Esc blurred inner, prevented; 1(b) runs; 2(a) and 2(b) `ends = [cancelled, no-match]`, nothing ran; 2(c) no ends, combo still pending; 2(d) `cancelled` once.
Handoff gap: the page must have focus or Chromium fires no `focusin` for `.focus()`. Without it 2(a) fails (`sr` runs). I enabled `Emulation.setFocusEmulationEnabled`. Worth a line in TEST_HANDOFF for anyone running it by hand (click the page first).
Firefox/WebKit not run.

### Commands
```
TMPDIR=$HOME/scratch/t_d4b3f957 npx vitest run packages/keymap/test/t5.round2.tester.test.ts   # 18 passed
npx vitest run        # 34 files, 670 tests passed
npx tsc -b; npx eslint .; npx prettier --check .; npm run check:keymap   # clean, "check:keymap OK (no dependencies)"
```

### Coverage of the round 2 required changes
Items 1, 2 and 3 are each covered above. Uncovered: none. The OWNER_GUIDE and README fixes are checked by wording only; I read them against the architect's list only through those patterns.

## Round 3 (card t_53c433b5, developer head 64ef18d)

Tests: `packages/keymap/test/t5.round3.tester.test.ts` (6 cases, all PASS).

| Case | Result |
|---|---|
| A11: no file under packages/keymap/test references OWNER_GUIDE/TEST_HANDOFF/TEST_REPORT/docs/tasks or `../../../` | PASS |
| Shadow section: sibling input outside scope gives no onEnd; combo `s r` still runs | PASS (fails on the round 2 observeRoots: mutant check) |
| Shadow section: input inside the section cancels exactly once | PASS |
| Light-DOM element target: sibling input outside gives no cancel | PASS |
| Document attach: shadow-root input still cancels once | PASS |
| After detach, root focus does nothing | PASS |

Commands: `git archive HEAD packages/keymap | tar -x -C ~/scratch/t5-r3`, then in packages/keymap `npm install && npm run build && npm test`: 23 files, 535 tests pass (package-only). Root: `npx vitest run` 673 pass before my file; `tsc --noEmit`, `eslint .`, `prettier --check .`, `npm run check:keymap` clean.

Handoff: clear and followable. Chromium steps were not run (jsdom only); they are manual/browser steps.

## Round 4 (tester, developer head 35bdc49)

Required changes: (1) typecheck red source-text scan removed, (2) root scope check on supplemental listener, (3) docs.

| Case | Result |
|---|---|
| Developer 2(a) moved-out root: no onEnd, `r` runs (jsdom) | pass |
| Developer 2(b) moved back: exactly one onEnd | pass |
| Developer 2(c) nested open roots still cancel | pass |
| Tester: Document target, same-root move cancels once | pass |
| Tester: root outside the section from the start never cancels, `r` runs | pass |
| Tester: nested root, outer host moved out: no cancel, `r` runs | pass |
| Tester: after detach, root listener no longer cancels | pass |
| **Chromium 159 replay of 2(a)** (Playwright, built `dist/index.js`): events `pending` then, after focusing the input in the moved root, nothing; `r` gives `run`. | pass |
| Chromium 2(b): host moved back, `s` then input focus gives `pending, end` | pass |

Tests added: `packages/keymap/test/t5.round4.tester.test.ts` (4 tests).

Commands: `npm run typecheck` (clean), `npm run lint` (clean), `npx prettier --check packages docs` (clean), `npx vitest run` (37 files, 681 tests before my file; all pass), `npm run check:keymap` (OK), package-only run from `git archive HEAD packages/keymap` plus my test: install, build, test = 26 files, 547 tests pass.

Criteria: all three architect changes are covered. Docs change 3 read in README and OWNER_GUIDE. Nothing uncovered. Handoff was followable; no browser binary needed installing (Playwright chromium was available).

## Round 5 (tester)
Head under test: bf6609a (developer) plus this commit (docs/test script only; no application code changed).

| Case | Result |
| --- | --- |
| `t5.round5.test.ts` window attachment, no pre-observation: one `cancelled` onEnd, `r` never runs | pass |
| `t5.round5.test.ts` document attachment, same | pass |
| `t5.round4.tester.test.ts` detach test (pending before detach, no onEnd and still pending after focus) | pass |
| Round-4 tests (moved out / moved back) and nested-root test unchanged | pass |
| Chromium replay, `attachKeymap(window)`, built `dist/index.js`, real clicks and keys | pass: pending after `s`; exactly one `cancelled`; `r` ran nothing (a separate `no-match` end for the lone `r` follows, as documented) |
| Chromium replay, `attachKeymap(document)` | pass, same result |

Commands: `npm run typecheck` (clean), `npm run lint` (clean, includes prettier), `npx prettier --check .` (clean), `npm run check:keymap` (OK), `npx vitest run` (39 files, 687 tests pass), `npm run build -w @solid/keymap`, `node docs/tasks/t_af0452c7/tester/round5-replay.mjs` (Playwright Chromium; both PASS), package-only copy via `git archive HEAD packages/keymap` + `npm install && npm run build && npm test` (27 files, 549 tests pass).

Acceptance criteria: the round-5 items (1 boundary by scope, 2 regression tests, 3 Chromium replay, 4 exact-head CI) are all covered, and the detach test is covered on its own; none uncovered. Handoff note: expected "exactly one onEnd" in the Chromium step is literally true only up to the inner-input click; the final `r` yields an unrelated `no-match` onEnd.
CI: first run on c6254f5 failed on lint (my replay script lacked an eslint no-undef waiver); fixed in the next commit. Exact-head CI on ffe6e66: [run 48402210216](https://github.com/jwiens-agent/solid/actions/runs/48402210216), success.
