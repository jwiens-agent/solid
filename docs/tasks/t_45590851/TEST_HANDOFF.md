# T19 test handoff

Card: t_45590851. Branch: `docs/t19-phase1-acceptance`. Docs only: `README.md`, `docs/OWNER_GUIDE.md`, `docs/ACCEPTANCE.md`, `packages/keymap/README.md`. No code changed.

## Setup

```sh
mkdir -p ~/scratch/t_45590851 && cd ~/scratch/t_45590851
git clone --branch docs/t19-phase1-acceptance <path to the solid repo> clean
cd clean
```

Delete `~/scratch/t_45590851` when you are done.

## AC2: follow the README word for word from a clean clone

1. In `clean/`, do exactly what `README.md` says, in order: Install (`npm ci`), Run (`npm run build`, `npm run preview`, open http://localhost:4173), Test (`npm run typecheck`, `npm run lint`, `npm test`, `npm run test:keymap`, `npm run check:keymap`), End-to-end (`mkdir -p ~/pwtmp && TMPDIR=~/pwtmp npx playwright install firefox chromium`, `npm run e2e:firefox`, `npm run e2e:chromium`).
2. Expected: every command ends with exit 0, except the known sandbox failure below. `npm test` shows `110 passed` files and `1807 passed` tests. e2e shows 177 tests per browser.
3. If port 4173 is busy, use the README's sandbox note (copy the config, change the port). Say so in your report. A step that does not work as written is a finding.
4. Known sandbox failure: Firefox `e2e/clipboard.spec.ts:125` ("AC3: keyboard and toolbar paths give the same project for every operation") failed for the developer on every run: the sandbox killed Firefox (`signal=SIGKILL`). Re-run it alone (`xvfb-run -a npx playwright test --project=firefox e2e/clipboard.spec.ts -g AC3`) and report what you see. If it passes for you, say so in the report: `docs/ACCEPTANCE.md` should then be corrected in review.
5. The README links `docs/ENERGYPLUS_INTERFACE.md` and `docs/FLUID_INTERFACE.md` (AC4): click both links on the PR page and see they open.

## AC3: the owner guide covers every default

Everything the guide must name is in `registry.list()` and `src/prefs/gestures.ts`.

1. Dump the registry. Put this file in `src/zz_dump.test.ts` in the clean clone, and run `npx vitest run --project app src/zz_dump.test.ts`:

   ```ts
   import { it } from 'vitest';
   import { writeFileSync } from 'node:fs';
   import { registry } from './core/registry';
   import { registerAll } from './core/registerAll';
   it('dump', () => {
     registerAll();
     writeFileSync(
       process.env.HOME + '/scratch/t_45590851/reg.json',
       JSON.stringify(registry.list(), null, 1),
     );
   });
   ```

   Delete the file afterwards.
2. Expected from the dump: 66 commands.
   - Every command with `keys` not empty appears in `docs/OWNER_GUIDE.md` section 15 with the same keys. This includes the ten `paste.*` commands (context `pastePreview`) and the arrows for `nudge.*`.
   - Every command with `tb` not null (17) appears in section 14, in the groups edit, file, project, tool, units.
   - Every command without keys is named in the list after the table in section 15.
3. Gestures: `src/prefs/gestures.ts` `DEFAULT_GESTURES` is `pan: Middle`, `orbit: Shift+Middle`, `zoom: Ctrl+Middle`, `drawOnGround: Alt+Left`. Section 11 of the guide has the same four rows.
4. Paste preview keys: section 9 lists ArrowLeft, ArrowRight, ArrowUp, ArrowDown, PageUp, PageDown, Tab, Shift+Tab, Enter, Escape.
5. Check that the guide also covers: boundary conditions and "partial" (section 6), Project settings with the north angle and plan versus true north (section 12), Preferences (section 11), the three paste modes (section 9), the shortcut manager with contexts, shared keys and conflicts (section 13), the ground modifier and how to change it (sections 2 and 11), Open's question (section 10), the canvas click giving the keys back (section 13), pan/orbit/zoom during a paste preview (section 9), the unbound "Draw box on the ground" after old preferences (section 2), and the highlight limit during a drag (sections 3 and 17).
6. List any command, key or gesture missing from the guide.

## ACCEPTANCE spot checks

Pick at least five rows of `docs/ACCEPTANCE.md` and open the named test. For each, confirm that the file and the test exist and test what the row says. Suggested: A6.1 (`e2e/paste-preview.spec.ts` AC3), A9 (`e2e/shared-shortcuts.spec.ts` AC9), A10 (`e2e/prefs.spec.ts` "gestures stored before T24"), A13.1 (`e2e/inspector.spec.ts` AC7), A13 (`e2e/file.tester.spec.ts` "T25 AC3").

Check also that the owner checklist O1 to O11 has all boxes **unchecked** (`- [ ]`) and that section 1 says which head the numbers are for (`6fcf9fa`).

## keymap README

`node` script to compare headings with exports: in `packages/keymap` after `npm run build -w @solid/keymap`, compare the `### \`name\`` headings of `packages/keymap/README.md` with `Object.keys(await import('./dist/index.js'))`. Expected: 28 exports, 28 headings, none missing. `npm test` also runs `packages/keymap/test/readme.test.ts`. The README's "Gestures" part was extended with the `Control`, `Option`, `Cmd` aliases and how solid uses the table.

## Full suite

```sh
npm test
```

Expected: 110 files, 1807 tests passed. CI: the PR changes only `*.md` and `docs/`, so CI skips it. Say so in your report.
