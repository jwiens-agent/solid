#!/bin/bash
# Runs each e2e spec file in its own playwright process (the sandbox OOM-kills one long run).
# usage: run-sandbox.sh <project>; needs `npx vite preview --port 4173` running and
# pw.sandbox.config.ts.txt copied as pw.sandbox.config.ts to the repo root.
proj=$1
for f in e2e/*.spec.ts; do
  echo "== $f"
  npx playwright test -c pw.sandbox.config.ts --project="$proj" "$f" 2>&1 | grep -E "✘|passed|failed|flaky|did not run|Killed" | tail -6
done
