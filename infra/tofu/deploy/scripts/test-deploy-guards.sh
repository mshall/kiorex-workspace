#!/usr/bin/env bash
# Offline test of the deploy.sh guards (no cloud): bash infra/tofu/deploy/scripts/test-deploy-guards.sh
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; fails=0
t() { # name expected_exit registry [env] [extra --tag args...]
  local name="$1" want="$2" reg="$3" env="${4:-test}"; shift 4 2>/dev/null || shift 3
  KX_OFFLINE=1 DEPLOY_BUCKET=none KX_REGISTRY="$reg" bash "$here/deploy.sh" "$env" --dry-run --tag platform=t --tag passport=t --tag pharmacy-api=t --tag lab-api=t "$@" >/dev/null 2>&1; rc=$?
  set -- "$name" "$want"
  if [ "$rc" = "$2" ]; then echo "ok   $1"; else echo "FAIL $1 (exit $rc, wanted $2)"; fails=$((fails+1)); fi
}
t "display name without dot or slash is refused" 65 "kx-test"
t "full registry URL passes" 0 "123456789012.dkr.ecr.eu-central-1.amazonaws.com/kx-test"
t "local registry with slash passes" 0 "registry.local/kx"
t "radiology tags without a registry service are refused (no URL file)" 65 "registry.local/kx" test --tag radiology-api=t --tag radiology-web=t
t "radiology api tag without its web tag is refused" 65 "registry.local/kx" test --tag radiology-api=t
t "dental tags without a registry service are refused (no URL file)" 65 "registry.local/kx" test --tag dental-api=t --tag dental-web=t
t "dental outside test is allowed now (production mode) but still needs its registry service" 65 "registry.local/kx" pilot --tag dental-api=t --tag dental-web=t
exit $fails
