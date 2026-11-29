#!/usr/bin/env bash
# Allocates the next free ADR number and creates the file, safely when several agents work at once.
# Usage: scripts/adr-new.sh "short-kebab-title"   -> prints the created path.
# Rule (founder, 30 Nov 2026): never hand-pick an ADR number; always run this script. `scripts/adr-new.sh --check` fails on duplicate numbers.
set -euo pipefail
cd "$(dirname "$0")/.."
DIR=_docs/adr
if [ "${1:-}" = "--check" ]; then
  dup=$(ls "$DIR" | grep -oE '^ADR-[0-9]+' | sort | uniq -d || true)
  if [ -n "$dup" ]; then echo "Duplicate ADR numbers:"; echo "$dup"; exit 1; fi
  echo "ADR numbers unique"; exit 0
fi
slug="${1:?usage: adr-new.sh short-kebab-title}"
LOCK=/tmp/kiorex-adr.lock
for i in $(seq 1 50); do mkdir "$LOCK" 2>/dev/null && break || sleep 0.2; done
trap 'rmdir "$LOCK" 2>/dev/null || true' EXIT
# highest number in the working tree AND in origin/main, so two checkouts cannot collide
max=$( { ls "$DIR" | grep -oE '^ADR-[0-9]+' ; git ls-tree --name-only origin/main "$DIR/" 2>/dev/null | sed 's#.*/##' | grep -oE '^ADR-[0-9]+' ; } | sed 's/ADR-//' | sort -n | tail -1)
n=$(printf "%03d" $((10#${max:-0} + 1)))
f="$DIR/ADR-$n-$slug.md"
printf "# ADR-%s: %s\n\n**Status: Proposed (date).**\n\n## Context\n\n## Decision\n\n## Alternatives\n\n## Consequences\n" "$n" "$slug" > "$f"
echo "$f"
