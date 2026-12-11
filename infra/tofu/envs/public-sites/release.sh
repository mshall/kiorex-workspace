#!/usr/bin/env bash
# Publish a built site, or go back to an earlier one. Run on the deployer's machine with HW_ACCESS_KEY / HW_SECRET_KEY set (never in a file or chat).
#   ./release.sh publish  patient|business <dist-dir> <bucket> <region>
#   ./release.sh rollback patient|business <release-id> <bucket> <region>
# Needs obsutil. The host picks a change up within a minute. Search engines stay blocked by the server header until privacy and terms exist.
set -euo pipefail
cmd="${1:?publish or rollback}"; site="${2:?patient or business}"; what="${3:?dist directory or release id}"; bucket="${4:?bucket}"; region="${5:?region}"
case "$site" in patient|business) ;; *) echo "unknown site: $site" >&2; exit 2 ;; esac
obs() { obsutil "$@" -i="${HW_ACCESS_KEY:?}" -k="${HW_SECRET_KEY:?}" -e="https://obs.$region.myhuaweicloud.com"; }
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
if [ "$cmd" = publish ]; then
  [ -f "$what/index.html" ] || { echo "no index.html in $what" >&2; exit 2; }
  # a test build must never reach the public names
  if grep -rqE 'test\.kiorly\.com|test\.kiorex\.com|localhost' "$what"; then echo "refused: the build names a test or local host" >&2; exit 3; fi
  id="$(date -u +%Y%m%dT%H%M%SZ)"
  COPYFILE_DISABLE=1 tar -czf "$tmp/$id.tar.gz" -C "$what" .
  obs cp "$tmp/$id.tar.gz" "obs://$bucket/$site/$id.tar.gz"
elif [ "$cmd" = rollback ]; then
  id="$what"; obs cp "obs://$bucket/$site/$id.tar.gz" "$tmp/$id.tar.gz"
else echo "unknown command: $cmd" >&2; exit 2; fi
sum="$( (command -v sha256sum >/dev/null && sha256sum "$tmp/$id.tar.gz" || shasum -a 256 "$tmp/$id.tar.gz") | cut -d' ' -f1)"
printf '%s %s' "$site/$id.tar.gz" "$sum" > "$tmp/current"
obs cp "$tmp/current" "obs://$bucket/$site/current"
echo "$site -> $id"
