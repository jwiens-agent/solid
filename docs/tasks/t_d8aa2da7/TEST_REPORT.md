# T29 test report (tester)

Head under test: `2dc8c1b` (developer's head, PR #44). No application code changed; I added no new tests
(the handoff's cases are already automated by the developer's `src/testing/probes.test.ts` and
`e2e/helpers.spec.ts`). I added only this report and the sandbox scripts in `docs/tasks/t_d8aa2da7/tester/`.

## Local (sandbox) results

Fresh clone in `~/scratch/t_d8aa2da7/pr`, `npm ci`. Sandbox: Linux arm64, Node 26.13.1, Playwright 1.65.2,
Chromium = Google Chrome for Testing 159.0.8154.6 (build chromium-1255), Firefox = Playwright build firefox-1572.
The sandbox is memory-starved: it OOM-kills `tsc`, `prettier .`, `vitest` with several workers, and `vite build`
next to a browser, and Chromium crashes at random ("Target crashed"). Results below say where that mattered.

| Command | Result |
|---|---|
| `npx tsc -b` (typecheck) | exit 0 (after one OOM kill when run alongside another job) |
| `npx eslint .` | exit 0 |
| `npx prettier --check .` | OOM-killed in the sandbox; the 17 changed `.ts`/`.md` files checked alone: pass. CI runs the whole of it (green) |
| `npx vitest run --maxWorkers=1` | 111 files, 1812 tests, all passed |
| `npm run build` | ok |
| `npx playwright test --list` main (6bc9787) | chromium 179, firefox 179 (33 files) |
| `npx playwright test --list` PR head | chromium 184, firefox 184 (34 files) |

### Chromium e2e (whole suite, one spec file per process, retries 3)

The single full-suite run is OOM-killed in the sandbox (`Killed` on the runner, three attempts), so I ran
each spec file in its own process against a hand-started `vite preview` (`tester/run-sandbox.sh chromium`,
config in `tester/pw.sandbox.config.ts.txt`). 30 of 34 files passed outright. The rest hit sandbox browser
crashes (`Target crashed`, `Page crashed`; even unmodified `draw.spec.ts` crashed) and each test passed when
rerun alone:

- `clipboard.spec.ts:292`, `edit-surface.spec.ts:158`, `helpers.spec.ts` (5/5), `draw.tester.spec.ts`,
  `draw.spec.ts` (9/9): passed on rerun, twice each.
- `perf.spec.ts` (5 tests) and `focus.spec.ts` (4 tests): run one test per process, with up to 5 tries; all 9
  passed (the unmodified "orbit and pan" test needed a third try).
- `inspector.spec.ts` AC1, and `clipboard.spec.ts` AC3: flaky in the file run, passed in a retry.

Every test passed at least once, none failed with an assertion error other than the crash class. The
clipboard, edit-surface, focus, inspector, selection, shared-shortcuts, paste-preview and perf specs that the
PR edited all passed. The crashes are closed through exact-head CI below.

### Firefox (headed, `xvfb-run -a`)

Does not run in this sandbox: the page never renders, and unmodified `e2e/smoke.spec.ts` fails the same way
(`expect(viewport).toBeVisible`). Same as the developer reported. Firefox is covered by CI only.

### Cases from TEST_HANDOFF.md

| # | Case | Result |
|---|---|---|
| 1 | `probe` returns a registered value | PASS (vitest, `probes.test.ts`) |
| 2 | `probe` throws on an unknown name | PASS |
| 3 | `screenOf` equals `Vector3.project` within 0.5 px | PASS |
| 4 | `screenOf` null with no canvas or behind the camera | PASS |
| 5 | helpers spec, each helper once | PASS in Chromium (5/5, repeated). Firefox: CI |
| 6 | Phase 1 suite unchanged, count = main + 5 | PASS: 179 -> 184 per browser by `--list` (the 5 are `helpers.spec.ts`) |
| 7 | No product change | PASS |

AC4 command and output (`cd` to the clone):

```
$ git diff --stat origin/main...HEAD -- src
 src/testing/hook.ts        |  57 ++++++++++++++++++++--
 src/testing/probes.test.ts | 117 +++++++++++++++++++++++++++++++++++++++++++++
 src/testing/probes.ts      |  32 +++++++++++++
 3 files changed, 202 insertions(+), 4 deletions(-)
```

### Moved specs: diff read, assertions not weakened

I read every diff of the 11 edited specs (`git diff origin/main...HEAD -- e2e/<spec>`).
- Each `click(pointOf(...))` or raw move/down/up on a face became `pickSurface`, which asserts the selection
  is exactly that one surface. That is stricter than before, not looser. The local `pointOf` copies were
  removed where no longer used (same poll, bounded 10 s, now in `faceScreenPoint`).
- `inspector.spec.ts` and `inspector.tester.spec.ts`: `'B · West wall'`/`'A · East wall'` became
  `surfaceLabel(...)`, which accepts the compass label and the D55 name only. No other assertion changed;
  no expected rejection became a success.
- `clipboard.spec.ts`: B's Shift click is `clickAt(..., {shift:true})`, same move/Shift/down/up sequence, Shift
  released in `finally`.
- `perf.spec.ts` "20 nudges": `pickRoom` instead of `pickSurface`, as the developer disclosed. The original click
  asserted nothing and then ran `selectRoom`; `pickRoom` does the same and additionally asserts the room is
  selected. Acceptable.
- `paste-preview.spec.ts` and `.tester.spec.ts`, `selection.spec.ts`, `shared-shortcuts.spec.ts`,
  `focus.spec.ts`, `edit-surface*.spec.ts`: click replacement only.
- The handoff's list of moved specs matches the diff (11 files).

### Mutation checks (scratch clone, reverted afterwards)

1. Camera: in `src/testing/hook.ts` line 157 `new PerspectiveCamera(FOV_DEGREES, ...)` -> `90`.
   `npx vitest run src/testing/probes.test.ts`: FAIL "matches Vector3.project ... within 0.5 px:
   expected 173.92777052554447 to be less than 0.5" (1 failed, 4 passed). Detected.
2. `pickSurface` first click moved 3000 px off and the retry also: `e2e/helpers.spec.ts` fails with
   `pickSurface(<id>, south): after two clicks at (344, 338) the selection is []` (3 failed, 2 passed). The error
   names the actual selection, and it clicks exactly twice. Detected.
3. `pickSurface` second click deleted: `helpers.spec.ts` still passes 5/5 (three runs). **Not detected.** Under the
   Phase 1 click rule the first click already selects the surface, so the retry is never reached, and no test
   forces a first click that picks the room. The handoff's mutation check ("delete the second `clickAt` ...
   `helpers.spec.ts` must fail") is therefore wrong for deletion; the camera mutation (1) is the one that works.
   Not a defect today. T31 (the D52 click rule) will exercise the retry, and should add the case.
4. First click moved off while the retry is intact: 4 of 5 passed; the one failure was a sandbox browser crash
   (`toBeVisible`), so inconclusive. Not rerun.

## Acceptance criteria coverage

| AC | Covered by |
|---|---|
| 1 probe registry and `screenOf` | `src/testing/probes.test.ts`; mutation 1 |
| 2 helpers used once, `pickSurface` exact | `e2e/helpers.spec.ts`; mutation 2 |
| 3 Phase 1 specs unchanged, counts | `--list` on main (179) and PR (184) per browser; whole-suite runs |
| 4 only `src/testing/**` | `git diff --stat` above |

No uncovered criteria. Unclear points in the handoff: the mutation instruction (deleting the second click) as
noted in mutation 3, and the setup line `git clone --branch ... <repo path>` (the branch lives on the GitHub
remote, not in the main checkout).

## Exact-head CI results

The exact-head CI result is in the PR's Verification section (https://github.com/jwiens-agent/solid/pull/44), not here.

## Round 1

Head under test: `2cc95dc` (developer round 1). I added no new tests; the developer's AC1 tests already cover the
round-1 cases, and I verified them by mutation. Only this section was added.

### Local results (sandbox)

| Case | Result |
|---|---|
| `grep -rn "Camera" src/testing` | only `cameraController` and `CameraInfo` names (hook.ts:2, 67, 68); no camera is built |
| `screenOf` and `screenPoint` use one projector | pass: hook.ts `screenOf` calls `projectWorld`; `screenPoint` averages the face vertices and calls `screenOf` |
| Viewport registers and clears it | pass: Viewport.tsx:74 `setScreenPointProbe((p) => { renderer.syncCamera(); return projectToRect(p, renderer.camera, rect()); })`, line 237 `setScreenPointProbe(null)`; T33 comment present |
| `git diff --stat origin/main...HEAD -- src` | only `src/testing/**` (hook.ts, probes.ts, probes.test.ts) plus Viewport.tsx, sceneSync.ts and sceneSync.test.tsx; I read the hunks: seam lines only, `draw()` untouched, no behaviour change |
| Mutation A: `camera.zoom = 1` before projecting | detected: `matches Vector3.project within 0.5 px for a room corner` fails |
| Mutation B: drop the NDC z range check | detected: `is null beyond far, in front of near, and behind the camera` fails |
| AC1 unit tests (corner within 0.5 px, beyond far null, stub exactness, null with none) | pass |
| `npx tsc --noEmit`, eslint, prettier, `npm run build` | clean |
| `npm test` | 111 files, 1816 tests passed |
| Chromium, per spec file | helpers 5, inspector 8, selection 8, draw 9, edit-surface 8, focus 4, shared-shortcuts 2: all passed |
| Hard-coded surface names in e2e | only helpers.spec.ts:87, 90, 91 (the `surfaceLabel` tests); inspector.spec.ts:280 uses `surfaceLabel('top', 'A')` |
| Firefox | not run locally; closed through exact-head CI |

Mutations were reverted (`git status` clean apart from this report).

### CI results (exact head)

The developer's head `2cc95dc`: `ci` success, 7m25s, run 49444656348. The result for my report commit is in the PR checks.
