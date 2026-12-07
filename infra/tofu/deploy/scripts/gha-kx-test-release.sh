#!/usr/bin/env bash
# GitHub Actions helper: serialize kx-test releases across product repos, then hand off to deploy.sh.
#
#   gha-kx-test-release.sh --tag product=tag [--tag product=tag ...] [--smoke-url URL]...
#
# Requires (env): DEPLOY_BUCKET, SSM_DOCUMENT, AWS_REGION, KX_REGISTRY
# Optional: LOCK_WAIT_MINUTES (default 30), LOCK_STALE_MINUTES (default 40)
#
# Cross-repo races: two product workflows must not rewrite release.env at once. This script takes an
# S3 create-only lock under locks/gha-deploy.lock before calling deploy.sh.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"

declare -a tags=()
declare -a smoke_urls=()
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) tags+=("$2"); shift 2 ;;
    --smoke-url) smoke_urls+=("$2"); shift 2 ;;
    -h|--help)
      sed -n '2,12p' "$0"
      exit 0
      ;;
    *) echo "unknown arg: $1" >&2; exit 64 ;;
  esac
done
[ "${#tags[@]}" -gt 0 ] || { echo "pass at least one --tag product=tag" >&2; exit 64; }

: "${DEPLOY_BUCKET:?set DEPLOY_BUCKET}"
: "${SSM_DOCUMENT:?set SSM_DOCUMENT}"
: "${AWS_REGION:?set AWS_REGION}"
: "${KX_REGISTRY:?set KX_REGISTRY (full ECR prefix, e.g. 123.dkr.ecr.eu-central-1.amazonaws.com/kx-test)}"

LOCK_KEY="locks/gha-deploy.lock"
LOCK_WAIT_MINUTES="${LOCK_WAIT_MINUTES:-30}"
LOCK_STALE_MINUTES="${LOCK_STALE_MINUTES:-40}"
LOCK_BODY="run=${GITHUB_RUN_ID:-local} repo=${GITHUB_REPOSITORY:-local} at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
lock_file="$(mktemp)"
printf '%s\n' "$LOCK_BODY" >"$lock_file"

release_lock() {
  # Only delete if we still own the lock body (best-effort; stale cleaner handles orphans).
  got="$(aws s3 cp "s3://${DEPLOY_BUCKET}/${LOCK_KEY}" - 2>/dev/null || true)"
  if [ "$got" = "$LOCK_BODY" ]; then
    aws s3 rm "s3://${DEPLOY_BUCKET}/${LOCK_KEY}" --only-show-errors || true
    echo "released deploy lock"
  fi
  rm -f "$lock_file"
}
trap release_lock EXIT

lock_age_minutes() {
  # Returns age in whole minutes, or empty if missing.
  local lm
  lm="$(aws s3api head-object --bucket "$DEPLOY_BUCKET" --key "$LOCK_KEY" --query LastModified --output text 2>/dev/null || true)"
  [ -n "$lm" ] && [ "$lm" != "None" ] || { echo ""; return 0; }
  python3 - "$lm" <<'PY'
import sys
from datetime import datetime, timezone
raw = sys.argv[1].replace("Z", "+00:00")
try:
    dt = datetime.fromisoformat(raw)
except ValueError:
    # e.g. Mon, 01 Jan 2026 12:00:00 GMT
    from email.utils import parsedate_to_datetime
    dt = parsedate_to_datetime(raw)
if dt.tzinfo is None:
    dt = dt.replace(tzinfo=timezone.utc)
print(int((datetime.now(timezone.utc) - dt.astimezone(timezone.utc)).total_seconds() // 60))
PY
}

acquire_lock() {
  local i age
  local attempts=$((LOCK_WAIT_MINUTES * 3)) # ~20s sleep
  for i in $(seq 1 "$attempts"); do
    if aws s3api put-object \
      --bucket "$DEPLOY_BUCKET" \
      --key "$LOCK_KEY" \
      --body "$lock_file" \
      --content-type text/plain \
      --if-none-match "*" >/dev/null 2>&1; then
      echo "acquired deploy lock ($LOCK_BODY)"
      return 0
    fi
    age="$(lock_age_minutes)"
    if [ -n "$age" ] && [ "$age" -ge "$LOCK_STALE_MINUTES" ]; then
      echo "stale lock (${age}m >= ${LOCK_STALE_MINUTES}m); clearing"
      aws s3 rm "s3://${DEPLOY_BUCKET}/${LOCK_KEY}" --only-show-errors || true
      continue
    fi
    echo "deploy lock held (age=${age:-unknown}m); waiting 20s ($i/$attempts)"
    sleep 20
  done
  echo "timed out waiting for deploy lock" >&2
  return 1
}

acquire_lock

# Preflight: free disk on the kx-test host (7 Dec 2026 disk-full during compose pull).
# SSM AWS-RunShellScript runs under /bin/sh (dash) — ship a base64 payload and exec with bash.
preflight_host_disk() {
  local min_gib="${MIN_FREE_GIB:-8}"
  local instance_id cid status out err payload b64 host_cmd
  instance_id="$(aws ec2 describe-instances \
    --region "$AWS_REGION" \
    --filters "Name=tag:KxEnv,Values=test" "Name=instance-state-name,Values=running" \
    --query 'Reservations[0].Instances[0].InstanceId' --output text 2>/dev/null || true)"
  if [ -z "$instance_id" ] || [ "$instance_id" = "None" ]; then
    echo "WARN: could not resolve kx-test instance for disk preflight; continuing" >&2
    return 0
  fi
  echo "disk preflight on $instance_id (min ${min_gib} GiB free)"
  payload="$(cat <<EOF
set -euo pipefail
MIN_FREE_GIB=${min_gib}
free_kib=\$(df -Pk / | awk 'NR==2 {print \$4}')
free_gib=\$(awk -v k="\$free_kib" 'BEGIN { printf "%.2f", k / 1048576 }')
if awk -v free="\$free_gib" -v need="\$MIN_FREE_GIB" 'BEGIN { exit !(free + 0 >= need + 0) }'; then
  echo "ok disk: \${free_gib} GiB free on / (min \${MIN_FREE_GIB} GiB)"
  exit 0
fi
echo "LOW DISK: \${free_gib} GiB free on / (min \${MIN_FREE_GIB} GiB); pruning unused docker images/containers..."
docker container prune -f >/dev/null 2>&1 || true
docker image prune -af >/dev/null
free_kib=\$(df -Pk / | awk 'NR==2 {print \$4}')
free_gib=\$(awk -v k="\$free_kib" 'BEGIN { printf "%.2f", k / 1048576 }')
if awk -v free="\$free_gib" -v need="\$MIN_FREE_GIB" 'BEGIN { exit !(free + 0 >= need + 0) }'; then
  echo "ok disk after prune: \${free_gib} GiB free on / (min \${MIN_FREE_GIB} GiB)"
  exit 0
fi
echo "LOW DISK after prune: \${free_gib} GiB free on / (min \${MIN_FREE_GIB} GiB)" >&2
exit 1
EOF
)"
  b64="$(printf '%s' "$payload" | base64 | tr -d '\n')"
  host_cmd="echo ${b64} | base64 -d | bash"
  cid="$(aws ssm send-command \
    --region "$AWS_REGION" \
    --instance-ids "$instance_id" \
    --document-name AWS-RunShellScript \
    --comment "kx-test disk preflight" \
    --parameters "$(jq -n --arg c "$host_cmd" '{commands:[$c]}')" \
    --query Command.CommandId --output text)"
  aws ssm wait command-executed --region "$AWS_REGION" --command-id "$cid" --instance-id "$instance_id" || true
  status="$(aws ssm get-command-invocation --region "$AWS_REGION" --command-id "$cid" --instance-id "$instance_id" --query Status --output text)"
  out="$(aws ssm get-command-invocation --region "$AWS_REGION" --command-id "$cid" --instance-id "$instance_id" --query StandardOutputContent --output text)"
  err="$(aws ssm get-command-invocation --region "$AWS_REGION" --command-id "$cid" --instance-id "$instance_id" --query StandardErrorContent --output text)"
  printf '%s' "$out"
  [ -n "$err" ] && [ "$err" != "None" ] && printf '%s' "$err" >&2
  if [ "$status" != "Success" ]; then
    echo "::error::kx-test disk preflight failed (status=$status). Free space on the host or run kx-test-disk-guard.sh --prune-unused via SSM." >&2
    return 1
  fi
}
preflight_host_disk

tag_args=()
for t in "${tags[@]}"; do
  tag_args+=(--tag "$t")
done

echo "releasing to kx-test: ${tags[*]}"
DEPLOY_BUCKET="$DEPLOY_BUCKET" SSM_DOCUMENT="$SSM_DOCUMENT" AWS_REGION="$AWS_REGION" \
  KX_REGISTRY="$KX_REGISTRY" \
  bash "$here/deploy.sh" test "${tag_args[@]}"

smoke() {
  local url="$1" i code
  for i in $(seq 1 36); do
    code="$(curl -sS -o /tmp/kx-smoke-body.txt -w '%{http_code}' -m 20 "$url" || echo 000)"
    if [ "$code" = "200" ]; then
      echo "smoke ok $url ($(head -c 160 /tmp/kx-smoke-body.txt))"
      return 0
    fi
    echo "smoke wait $url -> $code ($i/36)"
    sleep 10
  done
  echo "::error::smoke failed for $url" >&2
  return 1
}

if [ "${#smoke_urls[@]}" -gt 0 ]; then
  for u in "${smoke_urls[@]}"; do
    smoke "$u"
  done
fi
