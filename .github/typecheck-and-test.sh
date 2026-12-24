#!/usr/bin/env bash
# Typechecks and tests some apps, side by side. test.yml runs it inside the sandbox
# (.github/sandbox.sh), from the repo root.
#
#   .github/typecheck-and-test.sh <slug>…
#
# Only for a change to apps: with every workspace, the two fight over the CPU and take
# longer than one after the other.
#
# The typechecks run in the background and print once the tests are done, so the two
# don't mix in the log. Fails if either does, and always shows both.
set -uo pipefail

if [ $# -eq 0 ]; then
  echo "usage: $0 <slug>…" >&2
  exit 2
fi

run() {
  local script=$1 failed=0
  shift
  for app in "$@"; do
    npm run "$script" --if-present --workspace "apps/$app" || failed=1
  done
  return "$failed"
}

log=$(mktemp)
run typecheck "$@" >"$log" 2>&1 &
typecheck=$!
tests=0
run test "$@" || tests=$?
types=0
wait "$typecheck" || types=$?

echo
echo "Typecheck:"
cat "$log"
rm -f "$log"

[ "$types" -eq 0 ] || echo "::error::The typecheck failed (its output is above)."
[ "$tests" -eq 0 ] || echo "::error::The tests failed (their output is above)."
[ "$types" -eq 0 ] && [ "$tests" -eq 0 ]
