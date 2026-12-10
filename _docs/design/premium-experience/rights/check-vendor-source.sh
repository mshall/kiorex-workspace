#!/bin/sh
# Fails when any commit of a repository holds a byte-identical copy of a purchased template file.
#   sh check-vendor-source.sh <repo>      (needs full history: fetch-depth 0 in CI)
# Catches exact copies only. Adapted or minified vendor code still needs review.
here=$(cd "$(dirname "$0")" && pwd)
list=$(mktemp)
git -C "${1:-.}" rev-list --all --objects | cut -c1-40 | sort -u | comm -12 - "$here/vendor-blobs.sha1" > "$list"
n=$(wc -l < "$list" | tr -d ' ')
[ "$n" = 0 ] && { echo "no vendor files in history"; rm "$list"; exit 0; }
echo "$n purchased template file(s) in history (git blob ids):"; cat "$list"; rm "$list"; exit 1
