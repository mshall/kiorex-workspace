#!/usr/bin/env bash
# One complete cross-product harness run: sources at the origin tips -> fresh private stack -> every xp suite and the legacy cross-product suites -> report -> stop.
#   scripts/xp-run.sh            [--no-src] (reuse the last clones)  [--keep] (leave the stack up)
# Pin a repository with XP_REF_<REPO>=<sha> (see xp-stack.sh). Output: .e2e/xp-runs/<stamp>/ (vitest JSON + console log), platform/traceability/xp-run-results.json and the
# two matrices updated from that run. Exit code = the test run's exit code (a failed or skipped test is never turned into a pass).
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"; E2E="$ROOT/e2e"
SRC=1; KEEP=0; for a in "$@"; do case $a in --no-src) SRC=0;; --keep) KEEP=1;; esac; done
STAMP=$(date -u +%Y%m%dT%H%M%SZ); OUT="$ROOT/.e2e/xp-runs/$STAMP"; mkdir -p "$OUT"
cd "$E2E"
if [ $SRC = 1 ]; then scripts/xp-stack.sh src > "$OUT/src.log" 2>&1 || { tail -20 "$OUT/src.log"; exit 1; }; fi
scripts/xp-stack.sh drop >/dev/null 2>&1 || true
scripts/xp-stack.sh up > "$OUT/up.log" 2>&1 || { tail -30 "$OUT/up.log"; scripts/xp-stack.sh down; exit 1; }
eval "$(scripts/xp-stack.sh env)"
E2E_LAB_ORDERS_STACK=1 E2E_FULL_STACK=1 npx vitest run -c vitest.xp.config.ts --reporter=default --reporter=json --outputFile.json="$OUT/vitest.json" > "$OUT/vitest.log" 2>&1; rc=$?
tail -15 "$OUT/vitest.log"
# phase 2: 30-security needs every API booted with NODE_ENV=production: a SECOND fresh stack in production mode (XP_PROD=1), then the same report
JSONS="$OUT/vitest.json"
if [ "${XP_SKIP_SECURITY:-0}" != 1 ]; then
  scripts/xp-stack.sh down >/dev/null 2>&1; scripts/xp-stack.sh drop >/dev/null 2>&1 || true
  if XP_PROD=1 scripts/xp-stack.sh up > "$OUT/up-prod.log" 2>&1; then
    ( eval "$(XP_PROD=1 scripts/xp-stack.sh env)"; XP_FILES=test/30-security.e2e.ts npx vitest run -c vitest.xp.config.ts --reporter=default --reporter=json --outputFile.json="$OUT/vitest-security.json" > "$OUT/vitest-security.log" 2>&1 ); rc2=$?
    tail -6 "$OUT/vitest-security.log"; [ $rc2 = 0 ] || rc=$rc2; JSONS="$JSONS,$OUT/vitest-security.json"
  else tail -20 "$OUT/up-prod.log"; rc=1; fi
fi
cp "$ROOT/.e2e/xp-src/manifest.json" "$OUT/manifest.json"
node "$E2E/xp/report.mjs" "$JSONS" "$OUT/manifest.json" | tee "$OUT/report.txt"
[ $KEEP = 1 ] || scripts/xp-stack.sh down >/dev/null 2>&1
echo "run artefacts: $OUT (exit $rc)"; exit $rc
