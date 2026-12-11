# Owner guide: T19 fix round 1

This round fixes the docs the architect found wrong: the shortcut check in OWNER_GUIDE §16 (adding a shortcut appends, so remove the Ctrl+Z chip first), the status bar description, README links and the busy-port recipe, the orbit pivot, the Reset wording, the ACCEPTANCE note mapping, and the A6 Firefox closure rule (the sandbox kill is an environment failure; the Firefox CI runs close it). It also adds an optional Mac command to O2.

Check: open `docs/OWNER_GUIDE.md` §16 and follow it with `npm run dev`. Read `docs/ACCEPTANCE.md` §1 and the A6 row. Files to read: `docs/OWNER_GUIDE.md`, `README.md`, `docs/ACCEPTANCE.md`. Docs only; nothing was run beyond reading the code. Not done: optional n5 (move the D47 note).
