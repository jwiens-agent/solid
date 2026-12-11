# T18 test handoff: responsiveness with 50 rooms

Branch `feat/t18-perf-50`. All commands run from `/Users/jwiens/hermes-workspace/repos/solid` (the checkout of this branch).

## Setup

```
npm ci
node scripts/make-fixture-50.mjs --check      # fixture on disk equals the generator output
```

## What was built

- `scripts/make-fixture-50.mjs` writes `e2e/fixtures/rooms-50.solid.json`: 5 x 5 rooms on 2 storeys, each 4 x 3 x 3 m. Shared walls: 2 x 40 = 80 pairs; floor/ceiling pairs: 25. So 2 x (80 + 25) = 210 surfaces have a partner.
- `__solid.perf({reset?})` in `src/testing/hook.ts` returns `{events: [{kind, ms}], frames: [ms...]}`. `events` are the synchronous main-thread times of each pointermove/pointerdown/pointerup/keydown (kind is the command id that ran, `drag`, `ghost`, or the event type). `frames` are requestAnimationFrame intervals; the collector starts on the first `perf()` call.
- `e2e/perf.spec.ts`: the tests below plus a 2-room control (below).
- Hot-spot fix, `src/canvas/sceneSync.ts`: `syncRooms` used to throw away and rebuild every mesh (about 650 objects for 50 rooms) on every model change. It now keeps one coloured mesh plus one outline `LineSegments` (plus one marker object when a face has an override) per room, and rebuilds only rooms whose faces changed.

## Test cases

1. **Fixture / partner count (AC3).** Test `the fixture has 50 rooms and the generated partner count`. Expect 50 rooms, `surfaces().violations` empty, 210 partnered surfaces.
2. **Orbit and pan frame interval (report only, owner decision "B", 2026-12-10).** Shift+middle drag of 40 moves, then middle drag of 20 moves. The test logs median/p95/max and NEVER fails on them (no sandbox gate; the owner judges orbit smoothness on the Mac in T19, AC4). Expect the test to pass and print `PERF <browser> orbit frame interval ... limit=none (report only)`. Record the numbers, do not reject on them.
3. **Surface drag (AC1).** What a drag move measures: the preview draws plain boxes and derives no model on a move (`pushFace` derives the stored model, a memo hit), so p95 covers the pointermove handler and preview update only. Select the south wall of room `r1-2-0`, drag it 50 moves. The preview (`dragPreview()`) is non-null, per-event `drag` time p95 <= 8 ms, exactly one `surface.push` runs, undo restores the rooms and violations stay empty.
4. **20 nudges (AC1, AC3).** Select `r1-4-4`, press ArrowUp 20 times. `nudge.up` p95 <= 8 ms. Room y moved by 20 grid steps, `violations` empty, the south wall is now `externalWall` with no partner. One Ctrl+Z undoes exactly one nudge; 20 undos restore the rooms exactly and the partner count is 210 again.
5. **Paste ghost of 10 rooms (AC1).** Select 10 rooms, copy, `edit.pasteAtCursor`, 50 pointer moves. `ghost` p95 <= 8 ms. Esc leaves paste mode, still 50 rooms.
6. **Control (report only).** Same orbit on a 2-room slice; prints its numbers, never fails. Use it to tell sandbox noise from the app.
7. **CI mode (AC2).** `CI=1 npx playwright test e2e/perf.spec.ts --project=chromium` : the numbers are printed with `(report only)` and no limit failures. Correctness checks (1, 3 to 5) still run.

Run (production build, as always):

```
npm run e2e:firefox -- e2e/perf.spec.ts
npx playwright test e2e/perf.spec.ts --project=chromium
```

Lines starting `PERF` hold median, p95, max. Run each a few times: sandbox runs vary.

## Developer's numbers (sandbox, Playwright 1.65.2, Firefox under Xvfb, Chromium with SwiftShader, 3 runs each)

| metric | Chromium median / p95 | Firefox median / p95 | limit |
|---|---|---|---|
| drag pointermove | 0.2 / 0.4-0.8 ms | 0-1 / 1 ms | 8 ms |
| nudge | 1.2-1.4 / 2.6-3.3 ms | 2 / 3-8 ms | 8 ms |
| ghost pointermove | 0.5-0.6 / 1.5-2.3 ms | 1 / 2 ms | 8 ms |
| orbit frame interval | 16.7 / 50-67 ms | 17 / 68-74 ms | none, report only |
| control, 2 rooms, orbit frame interval | 16.7 / 33-50 ms | 17 / 43-51 ms | n/a |

Before the fix, 20 nudges in Chromium gave p95 80 ms (median 7-8 ms); now 2.6-3.3 ms.

Latest run after the owner decision (own port via `playwright.local.config.ts`, 2 runs each): Chromium orbit median 16.7-66.7 / p95 83-100 ms, pan p95 83-100 ms, 2-room control p95 67 ms; drag p95 0.7-1.2, nudge p95 2.7-3.2, ghost p95 1.8-2.3 ms. Firefox orbit median 17-68 / p95 71-124 ms, pan p95 68-1017 ms, control p95 18-51 ms; drag p95 1, nudge p95 3-5, ghost p95 2-3 ms, with isolated single stalls of 55-67 ms (max) in drag, nudge and ghost in one run each (median normal; host contention). If a gate fails only on such an isolated stall, re-run and report all runs.

The orbit/pan frame interval has no sandbox gate (owner decision). Earlier finding: the frame interval was above 34 ms, also with 2 rooms. The sandbox is shared with other tasks (free memory about 100 MB, Chromium crashed sporadically with "Target crashed"; the spec was run with `--retries` for that). A CPU profile of the orbit showed JS under 40 ms of 2.1 s; the rest is software rasterization (`(program)`). Disabling antialiasing gave p95 about 66 ms, merging all rooms into 3 draw calls changed nothing, removing outlines changed nothing. The tester should re-measure on a quieter machine; if p95 stays above 34 ms in both the 2-room control and the 50-room run, the limit is a sandbox floor and not a 50-room cost.

## Edge cases and failure paths

- Hidden rooms during a drag preview still hide their meshes (existing unit tests `hiddenRooms`).
- A face type change in a neighbour (placing room B next to A) rebuilds A's mesh: unit test `rebuilds a neighbour whose face type changes`.
- Override markers still counted: `markerCount()` existing test.

## Full suite

```
npx tsc -b && npm run lint && npx prettier --check . && npx vitest run
npx playwright test --project=chromium     # whole e2e, includes perf.spec.ts
npm run e2e:firefox
```

Expected: every command exits 0 and reports no failures.

## Round 1 update (after the tester's first pass)
- The nudge test now warms up (3 nudges, 3 undos) before the measured 20, which removed the sporadic 60-90 ms first-use stall. The orbit test also does a warm-up orbit.
- The 2-room control now runs inside the orbit test and is logged next to the 50-room numbers. The owner then decided (option b) to drop the orbit/pan gate: it is now report only.
- The local run needs its own port when 4173 is taken: use a gitignored `playwright.local.config.ts` that overrides the port.

## Round 1 fix checks

- `src/testing/perf.test.ts`: events before any `perf()` call record nothing and make no `solid:` measures; `perf({reset:true})` clears them. Remove the `if (!started) return;` lines in `src/testing/hook.ts`: both tests must fail.
- `src/canvas/sceneSync.reuse.test.tsx`: an override equal to the auto type rebuilds the room and shows the marker, gone after clear, back after undo. Remove `|${s.type.overridden ? 1 : 0}` from `faceKey` in `src/canvas/sceneSync.ts`: it must fail.
- Run `npx vitest run` (expect: no failures). The earlier tester-added `src/t18.tester.test.ts` was dropped, as `perf.test.ts` covers the fixture.
- Re-run `perf.spec` in both browsers; one rerun is allowed for an isolated host stall (report all runs).
