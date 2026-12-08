# T2 Command API: test handoff

Branch: `feat/t2-command-api` (local worktree branch `wt/t_2885824d`). Base: main e983a92.

## Setup
```
npm ci
```

## Full suite
```
npm run typecheck
npm run lint
npm test
npm run build
npm run e2e:chromium
npm run e2e:firefox
```
Expected: every command exits 0 and no test fails. The new tests are in `src/core/registry.test.ts`, `src/core/history.test.ts`, `src/core/commands.test.ts` and `e2e/commands.spec.ts`. (No count is pinned; compare with main's count plus the new files.)

## Test cases (acceptance criteria of PLAN T2)

| # | What | How | Expected | AC |
|---|---|---|---|---|
| 1 | Duplicate id | `registry.test.ts` "throws when an id is registered twice" | throws `already registered` | 1 |
| 2 | `list()` metadata | same file, "list() returns ..." | each entry has id, name, description, category, `keyContext` (default `global`), `modes` (default `['idle']`) | 1 |
| 3 | Unknown / disabled / bad args | same file | `{ran:false,reason:'unknown'}`, `'disabled'`, `'bad-args'` (with `message`); command body not called | 1 |
| 4 | `onRun` | same file | event has id, args, source, ran, reason; also fired for failed runs | 1 |
| 5 | Undo/redo | `history.test.ts` | one step per transact; undo+redo give the identical model object and selection; new transact clears redo; no-op adds no step; 500 cap drops the oldest; `clear()` empties both | 2 |
| 6 | No-argument rule | `commands.test.ts` "runs every registered command with no arguments" | no throw | 3 |
| 7 | Rule B lint | `src/lint-rules.test.ts` (existing) rejects `replaceState` from `core/store` and `core/history` in `src/ui` and `src/canvas`. Manual: put `import { replaceState } from '../core/store';` in `src/ui/Toolbar.tsx`, run `npm run lint` | lint error `no-restricted-imports`; revert afterwards | 4 |
| 8 | e2e hook | `npm run e2e:chromium` and `e2e:firefox`, spec `e2e/commands.spec.ts` | `window.__solid.commands()` lists `edit.undo` and `edit.redo` | 5 |
| 9 | Mode guard | `registry.test.ts` "mode guard" | in `pastePreview` a default command gives `reason:'mode'` and `isEnabled` false; `modes:['idle','pastePreview']` runs in both; `setMode` adds no undo step | 6 |
| 10 | Settings, prefs, clipboard | `history.test.ts` | `setProjectSettings({units:'SI'})` changes settings and prefs, no undo step; `setPrefs` only prefs; `setClipboard` no step | 7 |
| 11 | Rev 2 model | `history.test.ts` "initial state and model" | initial model `{rooms:[],northAngle:0,site:{all null}}`; a `northAngle` transact is one step, undo gives 0 | 8 |
| 12 | `keyContext` metadata (SPEC R3.9) | `registry.test.ts` | `keyContext` registered and listed, default `global` | R3.9 |
| 13 | `useAppState` selection | `src/core/hardening.test.ts`, describe "useAppState with an allocating selector" | (a) a selector closing over local state shows `dialog=null` after `setKey('dialog')`; (b) `s => s.tool` gets 0 extra renders for `setSelection([])` and `setPrefs({})`, exactly 1 for `setTool('drawBox')`; (c) `{tool}` with `shallowEqual` skips `setSelection([])`, re-renders after `setTool`, no `console.error`; (d) object selector without `isEqual` renders, no `console.error`, no loop; `shallowEqual` unit cases | round 2 change 1 |
| 13b | Freeze before record | same file, describe "transact freezes before it records" | a `transact` returning a model with a `Float32Array` throws `TypeError`; state, `undoDepth` 0, store and history listener calls all unchanged | round 2 change 3 |
| 13c | Dead history API gone | `grep -nE "takeUndo|takeRedo|export function push" src/core/history.ts` | no output | round 2 change 2 |
| 13d | Rule B: dynamic import | `src/lint-rules.test.ts` | `import('../core/context')`, `store`, `history` (and `context.ts`) in `src/ui/X.tsx` give `no-restricted-syntax`; `import('../core/registry')` and `commands.ts` files pass | round 2 change 4 |
| 13e | Tester file names | `ls src/core/*.tester.test.*` | `t2.tester.test.ts`, `t2.round1.tester.test.tsx` | round 2 change 6 |
| 14 | Deep freeze | same file "published state is deeply frozen" | in-place `northAngle` write in `transact` throws `TypeError`, state/undo depth/listeners unchanged; writes to `getState().project.model.site.name` and `selection` throw; undo then redo give the identical frozen model | review 2 |
| 15 | Rule B: context import | `src/lint-rules.test.ts` "the command context is internal" | `createContext`/`undo` from `core/context` in `src/ui` fail; `installUiPort` passes; `src/features/x/commands.ts` may import both. Manual: see OWNER_GUIDE check 8; both imports give `no-restricted-imports` | review 3a, AC4 |
| 16 | Read-only predicates | `hardening.test.ts` "predicates are read-only" | a predicate calling `setTool` throws an Error containing the command id from `isEnabled` and from `run`; tool unchanged; all seven write methods throw; `state` and `ui` readable | review 3b |
| 17 | Shared arg preparation | `hardening.test.ts` "shared argument preparation" | parser `"42"` gives `{n:42}` in both; `"abc"`: `isEnabled` false, `run` `bad-args` with message; omitted args skip parsing | review 4 |
| 18 | Commit before notify | `hardening.test.ts` "commit before notify" | history listeners see `[northAngle, canUndo, canRedo]` = `[42,T,F]`, `[0,F,T]`, `[42,T,F]` for transact, undo, redo; store listeners see the same; a throwing history listener during undo leaves model 0, `canUndo` false, `canRedo` true | review 5 |
| 19 | README untouched | `git diff e983a92 -- README.md` | empty | review 6 |

## Edge cases
- Browser check: `npm run dev`, open the page, in the console run `__solid.run('edit.undo')`: result `{ran:false, reason:'disabled'}`; `__solid.log()` shows the entry with source `test`.
- `__solid.state().project.model` equals `{rooms:[],northAngle:0,site:{name:null,latitude:null,longitude:null,timeZone:null,elevation:null}}`.
- A command that returns a rejected promise is logged with `console.error`, and `run` still reports `ran: true`.

## Notes for the tester
- `DialogId` includes `'project'`. `UiPort` and `CameraPort` have no-op defaults (`installUiPort` replaces them), because later tasks implement them.
- Undo and redo are internal functions of `src/core/context.ts`, used only by `edit.undo` and `edit.redo` in `src/features/edit/commands.ts`.
