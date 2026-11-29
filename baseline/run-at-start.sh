#!/bin/sh
# `npm run check:baseline:start` (SPEC §7.5 "At start"): the baseline
# comparison in the pinned starting-point environment.
#   1. git worktree add <tmp> start   (an isolated checkout of the tag)
#   2. npm ci there, from the lockfile at `start`
#   3. copy in baseline/ from the current checkout as the comparison runner
#   4. run Arm S against the fixtures at `start`
#   5. run Arm A, which must report UNAVAILABLE: `start` has no src/
#   6. remove the worktree (also on failure or interrupt)
# Needs the same browser setup as the starting-point workflow (README):
# PUPPETEER_EXECUTABLE_PATH pointing at Chrome, and npm registry access (or a
# warm npm cache) for `npm ci`.
set -eu

ROOT=$(git rev-parse --show-toplevel)
TMP=$(mktemp -d "${TMPDIR:-/tmp}/rb-start-XXXXXX")
WT="$TMP/start"
cleanup() {
  git -C "$ROOT" worktree remove --force "$WT" >/dev/null 2>&1 || true
  git -C "$ROOT" worktree prune >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT INT TERM

git -C "$ROOT" worktree add --quiet --detach "$WT" start
START_SHA=$(git -C "$WT" rev-parse HEAD)
RUNNER_SHA=$(git -C "$ROOT" rev-parse HEAD)
if [ -n "$(git -C "$ROOT" status --porcelain -- baseline)" ]; then RUNNER_STATE=" (with uncommitted changes in baseline/)"; else RUNNER_STATE=""; fi
echo "Comparison runner: baseline/ from commit $RUNNER_SHA$RUNNER_STATE"
echo "Starting point:    tag start = commit $START_SHA"
echo ""

if [ -e "$WT/src" ]; then
  echo "FAIL: the start checkout unexpectedly contains src/"
  exit 1
fi

echo "npm ci at start (lockfile at start; Puppeteer's own browser download skipped)..."
(cd "$WT" && PUPPETEER_SKIP_DOWNLOAD=1 npm ci --no-audit --no-fund --loglevel=error)
cp -R "$ROOT/baseline" "$WT/baseline"
echo ""

set +e
(cd "$WT" && node baseline/compare.mjs)
code=$?
set -e

echo ""
if [ "$code" -eq 3 ]; then
  echo "PASS (pinned run at start): Arm S as expected; Arm A UNAVAILABLE because src/ does not exist at start."
  exit 0
fi
echo "FAIL (pinned run at start): expected compare.mjs to exit 3 (Arm S as expected, Arm A unavailable); it exited $code."
exit 1
