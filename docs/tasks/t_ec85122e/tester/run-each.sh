#!/bin/sh
# Runs each test of a spec alone by file:line (the sandbox crashes whole-file runs), up to 3
# attempts each. Only a "Target crashed" is retried; any other failure is reported as real.
spec=${1:-e2e/ortho.spec.ts}
base=$(basename "$spec")
names=$(mktemp)
npx playwright test "$spec" --project=chromium --list 2>&1 | grep '›' | sed -E "s/.*$base:([0-9]+):[0-9]+ › (.*)/\1|\2/" > "$names"
while IFS='|' read -r line title; do
  ok=crash-x4
  for a in 1 2 3 4; do pkill -f "vite preview" 2>/dev/null; sleep 2
    out=$(npx playwright test "$spec:$line" --project=chromium --workers=1 --reporter=line 2>&1)
    if echo "$out" | grep -q "1 passed"; then ok="pass(attempt $a)"; break; fi
    if ! echo "$out" | grep -qE "Target crashed|SIGKILL|Killed|already used"; then ok="FAIL-real"; echo "$out" | tail -25; break; fi
  done
  echo "$ok :: $line $title"
done < "$names"
rm -f "$names"
