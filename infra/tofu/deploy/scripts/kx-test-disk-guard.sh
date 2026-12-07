#!/usr/bin/env bash
# Pre-flight free-disk check for the kx-test host (and local dry runs).
#
# Usage:
#   bash infra/tofu/deploy/scripts/kx-test-disk-guard.sh
#   MIN_FREE_GIB=8 bash infra/tofu/deploy/scripts/kx-test-disk-guard.sh [--path /]
#   bash infra/tofu/deploy/scripts/kx-test-disk-guard.sh --prune-unused
#
# Exit 0 when free space on the target path is at least MIN_FREE_GIB (default 8).
# Exit 1 when free space is below the threshold (or prune fails after a low reading).
# Exit 64 on bad args.
#
# Context (7 Dec 2026): kx-test host root (~29G) filled during multi-product
# `docker compose pull` ("no space left on device"). SSM pruned unused images
# (~15.6GB) then Deploy to kx-test succeeded. Rollback artefacts under
# releases/ must never be deleted by opportunistic prune — this script only
# prunes unused Docker images/containers (never release tarballs).
set -euo pipefail

MIN_FREE_GIB="${MIN_FREE_GIB:-8}"
TARGET_PATH="/"
PRUNE=0

while [ $# -gt 0 ]; do
  case "$1" in
    --path)
      TARGET_PATH="${2:?--path requires a directory}"
      shift 2
      ;;
    --prune-unused)
      PRUNE=1
      shift
      ;;
    -h|--help)
      sed -n '2,20p' "$0"
      exit 0
      ;;
    *)
      echo "unknown arg: $1" >&2
      exit 64
      ;;
  esac
done

if ! [[ "$MIN_FREE_GIB" =~ ^[0-9]+([.][0-9]+)?$ ]]; then
  echo "MIN_FREE_GIB must be a number (GiB), got: $MIN_FREE_GIB" >&2
  exit 64
fi

free_kib="$(df -Pk "$TARGET_PATH" | awk 'NR==2 {print $4}')"
if ! [[ "$free_kib" =~ ^[0-9]+$ ]]; then
  echo "could not read free space for $TARGET_PATH" >&2
  exit 1
fi

# df -Pk reports 1K-blocks; convert to GiB with integer + one decimal for logs.
free_gib="$(awk -v k="$free_kib" 'BEGIN { printf "%.2f", k / 1048576 }')"
need="$MIN_FREE_GIB"

awk -v free="$free_gib" -v need="$need" 'BEGIN { exit !(free + 0 >= need + 0) }' && {
  echo "ok disk: ${free_gib} GiB free on ${TARGET_PATH} (min ${need} GiB)"
  exit 0
}

echo "LOW DISK: ${free_gib} GiB free on ${TARGET_PATH} (min ${need} GiB)" >&2

if [ "$PRUNE" = 1 ]; then
  if ! command -v docker >/dev/null 2>&1; then
    echo "docker not available; cannot --prune-unused" >&2
    exit 1
  fi
  echo "pruning unused docker images/containers (release artefacts under releases/ are not touched)..." >&2
  # Do not use --volumes: host Postgres / named volumes must stay.
  docker container prune -f >/dev/null 2>&1 || true
  docker image prune -af >/dev/null
  free_kib="$(df -Pk "$TARGET_PATH" | awk 'NR==2 {print $4}')"
  free_gib="$(awk -v k="$free_kib" 'BEGIN { printf "%.2f", k / 1048576 }')"
  awk -v free="$free_gib" -v need="$need" 'BEGIN { exit !(free + 0 >= need + 0) }' && {
    echo "ok disk after prune: ${free_gib} GiB free on ${TARGET_PATH} (min ${need} GiB)"
    exit 0
  }
  echo "LOW DISK after prune: ${free_gib} GiB free on ${TARGET_PATH} (min ${need} GiB)" >&2
fi

exit 1
