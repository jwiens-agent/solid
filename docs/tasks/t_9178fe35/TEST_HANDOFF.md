# T28 test handoff: canvas focus and small test gaps

Branch `feat/t28-canvas-focus`. Card t_9178fe35. Plan: docs/PLAN.md T28, D47, D48.

## Setup (from the repo root)

```
git fetch origin && git checkout feat/t28-canvas-focus
npm ci
```

Playwright serves the build on port 4173 (`--strictPort`). If that port is busy, stop what holds it.

## Run everything

```
npm run typecheck
npm run lint
npm test
npm run e2e:chromium
npm run e2e:firefox
```

Expected: every command exits 0 and nothing fails. Do not compare against a fixed test count: count the new tests instead (see below).

Targeted runs:

```
npx vitest run src/canvas/tools/drawBox.test.ts src/canvas/Viewport.test.tsx
npm run e2e:chromium -- e2e/focus.spec.ts e2e/paste-preview.spec.ts
npm run e2e:firefox -- e2e/focus.spec.ts e2e/paste-preview.spec.ts
```

## Test cases

| # | What | Input | Expected | AC |
|---|------|-------|----------|----|
| 1 | Unit: a press blurs a focused element outside the viewport, keeps one inside | `Viewport.test.tsx`, "a press blurs a focused element outside the viewport…" | passes | D47 |
| 2 | e2e `focus.spec.ts` "surface type list": select A's east wall, focus the surface type list, click A's south wall, press ArrowRight | real mouse and keyboard | list is not focused, `activeElement` is body or canvas, type overrides unchanged, one new `nudge.right` entry with source `keyboard` and `ran: true`, A's depth changes, B unchanged | AC1 |
| 3 | e2e "typed Inspector width": select room A (`selection.selectSurface` then `selection.selectRoom`), type `6` in the width field, click B's south wall, ArrowRight, then Ctrl/Ctrl+Z twice | real input | width is 1.8288 m after the click, field not focused, ArrowRight nudges (one `nudge.right` entry), first undo reverts the nudge, second restores width 4 (one undo step for the field) | AC1 |
| 4 | e2e "focused toolbar button": Tab to the first toolbar button, click B's south wall, press Enter | real input | nothing outside the viewport is focused, the button's command gets no new log entry | AC2 |
| 5 | e2e "height prompt": press `b`, click twice, height input is focused, click the canvas | real input | the prompt is not blurred before the tool runs; the click confirms the default height: prompt gone, one room, draw phase `idle` | AC3 |
| 6 | Unit n5: `drawBox.test.ts` "leaves Esc alone during a paste preview" | — | passes; fails if the `s.mode.kind !== 'idle'` check in `attachDrawBoxKeys` is removed | AC4 |
| 7 | n6: `src/features/clipboard/commands.ts` has no `as never`; `npm run typecheck` and `npm run lint` pass | `grep -n "as never" src/features/clipboard/commands.ts` prints nothing | | AC5 |
| 8 | R1: `paste-preview.spec.ts` AC5 compares the unit view direction (`target − position`) after the Shift+middle drag with the one after the pan | real input | direction differs by more than 0.01; fails when orbit is routed to pan | AC6 |
| 9 | R2: `docs/tasks/t_df56b2fb/OWNER_GUIDE.md` lines 7–8 | read | "View commands (pan, orbit, zoom) and dialog completion work during a preview." | R2 |
| 10 | Poll rule | read `e2e/focus.spec.ts` | cursor reads sit in `expect.poll` (10 s) and move the mouse again on null; wall points are polled | AC7 |

## Mutations to show (then revert each)

1. Remove the `active.blur()` call in `Viewport.tsx`: `focus.spec.ts` "focused toolbar button" fails in both browsers. (The surface-list and width-field tests also pass without the blur in both browsers I ran: the browser itself drops focus from a select and a text box on this click. The toolbar button is the case that keeps focus, so it is the one that proves the rule.)
2. Remove the `|| s.mode.kind !== 'idle'` check in `attachDrawBoxKeys` (`src/canvas/tools/drawBox.ts`): the n5 unit test fails.
3. Route orbit to pan (the Shift+middle gesture runs the pan code): the R1 check in `paste-preview.spec.ts` AC5 fails.
4. Scratch check for n6 (never commit): add `{ id: 'bad' }` to the `builtIn` array in `src/features/clipboard/commands.ts`: `npm run typecheck` fails. (The developer ran this once and reverted it.)

## Edge cases

- Height prompt: a click on the canvas in the height phase confirms the height exactly as before T28.
- A focused element inside the viewport container is never blurred (unit test 1).
- Press on the orbit cube with a toolbar button focused also gives the keys back (the blur runs before the cube).

## Notes

- The tool click on a wall selects a surface (not a room), so the arrow key pushes that wall; "the selected room moves" in the plan text is tested as "the clicked wall's room changes".
