# Test handoff: T19 fix round 1 (docs only)

Branch `docs/t19-phase1-acceptance`, PR #40. Docs only, so CI skips by design. Check each item against the code.

1. OWNER_GUIDE §16: follow steps 1 to 3 in a browser (`npm run dev`, `k m`). Remove the Ctrl+Z chip, add Ctrl+Shift+U, Save: Ctrl+Shift+U undoes, Ctrl+Z does not. After Export, Reset all, Import, Save: same.
2. OWNER_GUIDE §1 Status bar line matches `src/ui/StatusBar.tsx`.
3. README: the Documents list and Layout links resolve to real files.
4. README busy-port note: try the recipe (copy `playwright.config.ts` to `playwright.port.config.ts`, change port in three places, `npm run e2e:firefox -- -c playwright.port.config.ts`). Do not commit the copy.
5. OWNER_GUIDE §11 Reset line says "Reset, Reset all or importing a file" (`ShortcutManager.tsx`).
6. OWNER_GUIDE §8 orbit pivot sentence matches `src/canvas/camera.ts`.
7. ACCEPTANCE notes line (T27/T28/T26 mapping) and §1 cite the tester's re-run in `docs/tasks/t_45590851/TEST_REPORT.md`.
8. ACCEPTANCE §1 closure rule, A6 row and O2 optional command.
Also done: n1 (view keys in preview), n4 (Ctrl+Left on Mac). Not done: n5.
`git diff --stat origin/main` must list only .md files.
