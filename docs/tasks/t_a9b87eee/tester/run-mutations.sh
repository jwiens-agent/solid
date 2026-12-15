#!/bin/sh
# Runs each T34 mutation against the unit tests and prints the failing test names. Usage: run-mutations.sh <repo>
cd "$1" || exit 1
for m in tol2 invert viewaxis ownsnap; do
  python3 docs/tasks/t_a9b87eee/tester/mutate.py . $m || continue
  echo "=== mutation $m"
  npx vitest run --maxWorkers=1 src/canvas/straightOn.test.ts src/canvas/straightOn.tester.test.ts \
    src/canvas/tools/roomDrag.test.ts src/canvas/tools/roomDrag.tester.test.ts 2>&1 \
    | grep -E "^\s+×|Tests " | cut -c1-200
  git checkout -q src/canvas/straightOn.ts src/canvas/tools/roomDrag.ts
done
