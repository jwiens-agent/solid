Changed: the CI job timeout in `.github/workflows/ci.yml` goes from 10 to 15 minutes, and docs/PLAN.md records it (flag at 13 minutes).
Why: the `ci` job now takes about 9m07s-9m20s, and T35's run (PR #49) was cancelled at the 10-minute limit with no test failure (your decision on Q26, 2026-12-15).
