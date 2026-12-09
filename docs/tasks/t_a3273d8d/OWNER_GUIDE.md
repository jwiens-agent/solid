# T7: Model edit and site operations

## What changed and why
The model can now be edited by pure functions in `src/model/ops.ts`: push a face (shared walls move together and a room never gets smaller than one grid step), move, duplicate, add and delete rooms, set room properties, set or clear a surface type override, and set the north angle and site data. `src/model/site.ts` validates site data. Tests prove that surfaces, partners and overlaps stay correct after every operation and after undo and redo, using 200 random sequences of 20 operations.

## Run it
```
cd /Users/jwiens/hermes-workspace/repos/solid/.worktrees/t_a3273d8d
npm ci
npx vitest run src/model
```
There is no screen change yet; the buttons that use these operations come in later tasks.

## Manual checks
1. `npx vitest run src/model/ops.surfaces.test.ts`: all pass, including the two 200-sequence tests.
2. To see a failure message: in `ops.ts`, change `if (dw === 0) return model;` to `if (dw === 99) return model;` and rerun `ops.test.ts`. A test about the same model object fails. Undo the change.
3. `npm run lint && npm run typecheck`: clean.

## Files to read, in order
1. `src/model/site.ts`: north angle and site validation.
2. `src/model/ops.ts`: all operations. Start with `pushFace`.
3. `src/model/ops.test.ts`: behaviour of each operation.
4. `src/model/ops.surfaces.test.ts`: scripted cases, random sequences, undo and redo.
5. `src/model/site.test.ts`: site rules.

## Known limits
- `snapPushDistance` and `snapValue` live in `ops.ts`; the plan puts a grid helper in a later task, which may move them.
- Not tested in a browser; nothing is wired to the UI yet.
- Unrelated: with `/tmp` full, two core test files fail to load (environment, also on main).

Kanban card: t_a3273d8d
