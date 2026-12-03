#!/usr/bin/env bash
# Build a release bundle and hand it to the host. Works from a laptop (read-only review first: --dry-run) and from CI.
#
#   deploy.sh <test|pilot|prod> [--tag product=<image tag>]... [--rollback] [--dry-run]     (KX_OFFLINE=1: never contact the cloud)
#
# Needs: DEPLOY_BUCKET (and for AWS push mode SSM_DOCUMENT, AWS_REGION) in the environment, or `tofu` able to read the env's outputs.
# KX_PROVIDER=aws (default) uses S3 + SSM Run Command; KX_PROVIDER=huawei uses OBS (obsutil) and the host polls every 60 s.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$here/.." && pwd)"; tofu_root="$(cd "$root/.." && pwd)"; ws="$(cd "$tofu_root/../.." && pwd)"
env_id="${1:?usage: deploy.sh <test|pilot|prod> [--tag product=tag]... [--rollback] [--dry-run]}"; shift
provider="${KX_PROVIDER:-aws}"; dry=0; rollback=0; declare -a tags=()
while [ $# -gt 0 ]; do case "$1" in --tag) tags+=("$2"); shift 2;; --dry-run) dry=1; shift;; --rollback) rollback=1; shift;; *) echo "unknown arg $1" >&2; exit 64;; esac; done
case "$env_id" in test|pilot|prod) ;; *) echo "env must be test, pilot or prod" >&2; exit 64;; esac

if [ -z "${DEPLOY_BUCKET:-}" ] && command -v tofu >/dev/null; then
  out="$(tofu -chdir="$tofu_root/envs/$env_id" output -json deploy 2>/dev/null || true)"
  [ -n "$out" ] && { DEPLOY_BUCKET="$(jq -r .deploy_bucket <<<"$out")"; SSM_DOCUMENT="${SSM_DOCUMENT:-$(jq -r '.ssm_document // empty' <<<"$out")}"; }
fi
: "${DEPLOY_BUCKET:?set DEPLOY_BUCKET (tofu output deploy)}"

cp_obj() { if [ "$provider" = aws ]; then aws s3 cp "$1" "$2" --only-show-errors --sse AES256; else obsutil cp "$1" "$2" -f >/dev/null; fi; }
# Upload a release tree so the destination ends up EXACTLY equal to the source. Not `aws s3 sync` alone: sync skips a file when the size is
# equal and the local copy is not newer, and release files have the same byte length from one release to the next (fixed-width tags and
# release id). A rollback promotes a downloaded copy that is older than releases/current, so sync copied nothing and the host re-applied the
# release it was already on (found by the Gate F rollback drill on kx-test, 3 Dec 2026). cp overwrites every file; sync --delete then only
# removes keys that are not in the source.
sync_up() { if [ "$provider" = aws ]; then aws s3 cp "$1" "$2" --recursive --only-show-errors --sse AES256 && aws s3 sync "$1" "$2" --only-show-errors --delete --sse AES256; else obsutil sync "$1" "$2" -f >/dev/null; fi; }
sync_dn() { if [ "$provider" = aws ]; then aws s3 sync "$1" "$2" --only-show-errors --delete; else obsutil sync "$1" "$2" -f >/dev/null; fi; }
scheme() { if [ "$provider" = aws ]; then echo "s3://$DEPLOY_BUCKET"; else echo "obs://$DEPLOY_BUCKET"; fi; }

trigger() {
  local mode="$1" want="${2:-}"
  if [ "$provider" = aws ]; then
    : "${SSM_DOCUMENT:?set SSM_DOCUMENT}"
    cid="$(aws ssm send-command --document-name "$SSM_DOCUMENT" --parameters "mode=$mode" --targets "Key=tag:KxEnv,Values=$env_id" --comment "kx deploy $env_id" --query Command.CommandId --output text)"
    echo "SSM command $cid sent; waiting"
    for _ in $(seq 1 90); do
      sleep 10
      st="$(aws ssm list-command-invocations --command-id "$cid" --query 'CommandInvocations[0].Status' --output text)"
      case "$st" in Success)
        # the host writes the id it applied to state/<env>/applied; "Success" alone does not prove the intended release is running
        if [ -n "$want" ]; then
          got="$(aws s3 cp "$(scheme)/state/$env_id/applied" - 2>/dev/null || echo unknown)"
          [ "$got" = "$want" ] || { echo "host reports release $got applied, expected $want" >&2; return 1; }
        fi
        echo "deploy applied${want:+ ($want)}"; return 0;; Failed|Cancelled|TimedOut) aws ssm list-command-invocations --command-id "$cid" --details --query 'CommandInvocations[0].CommandPlugins[0].Output' --output text | tail -40; return 1;; esac
    done; echo "timed out waiting for the host" >&2; return 1
  else
    echo "pull-based deploy: the host applies the new release id within about 60 seconds (kx-deploy-poll.timer)."
  fi
}

if [ "$rollback" = 1 ]; then
  [ "$dry" = 1 ] && { echo "would promote releases/previous to releases/current for $env_id and apply it"; exit 0; }
  rb="$(mktemp -d)"; trap 'rm -rf "$rb"' EXIT
  sync_dn "$(scheme)/releases/previous/" "$rb/prev"; [ -f "$rb/prev/RELEASE_ID" ] || { echo "no previous release to roll back to" >&2; exit 66; }
  # promote in object storage first, so a pull-mode host (which follows releases/current) does not flip back to the bad release
  sync_up "$rb/prev/" "$(scheme)/releases/current/"
  trigger apply "$(cat "$rb/prev/RELEASE_ID")"; exit $?
fi

work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT; rel="$work/release"; mkdir -p "$rel/urls"
cp "$root/compose/docker-compose.yml" "$root/compose/Caddyfile" "$root/compose/kx-guard-otp.sh" "$rel/"; chmod 0644 "$rel/kx-guard-otp.sh"; cp "$root/compose/$env_id/docker-compose.override.yml" "$rel/"

# 1. image tags: start from the release that is running now, then apply --tag overrides
if [ "${KX_OFFLINE:-0}" != 1 ] && sync_dn "$(scheme)/releases/current/" "$work/prev" 2>/dev/null && [ -f "$work/prev/release.env" ]; then cp "$work/prev/release.env" "$rel/release.env"; else : > "$rel/release.env"; fi
upsert() { local k="$1" v="$2"; grep -v "^$k=" "$rel/release.env" > "$rel/.t" || true; echo "$k=$v" >> "$rel/.t"; mv "$rel/.t" "$rel/release.env"; }
for t in ${tags[@]+"${tags[@]}"}; do
  p="${t%%=*}"; v="${t#*=}"
  case "$p" in platform) upsert PLATFORM_TAG "$v";; passport) upsert PASSPORT_TAG "$v";; pharmacy-api) upsert PHARMACY_API_TAG "$v";; lab-api) upsert LAB_API_TAG "$v";; radiology-api) upsert RADIOLOGY_API_TAG "$v";; radiology-web) upsert RADIOLOGY_WEB_TAG "$v";; dental-api) upsert DENTAL_API_TAG "$v";; dental-web) upsert DENTAL_WEB_TAG "$v";; orthanc) upsert ORTHANC_TAG "$v";; *) echo "unknown product $p" >&2; exit 64;; esac
done
reg="${KX_REGISTRY:-}"
# the host pulls from this value: a display name such as "kx-test" makes `docker compose pull` fail on the host, so refuse it here
if [ -n "$reg" ]; then case "$reg" in *.*|*/*) ;; *) echo "KX_REGISTRY must be a full registry URL (for example <account>.dkr.ecr.<region>.amazonaws.com/kx-<env>), got '$reg'" >&2; exit 65;; esac; upsert KX_REGISTRY "$reg"; fi
upsert KX_ENV "$env_id"
for k in KX_REGISTRY PLATFORM_TAG PASSPORT_TAG PHARMACY_API_TAG LAB_API_TAG; do grep -q "^$k=." "$rel/release.env" || { echo "release.env is missing or has an empty $k (pass --tag and KX_REGISTRY on the first deploy)" >&2; exit 65; }; done
# Radiology and Dental are optional (dormant, G-P1-08): their tags come in pairs (API and web) or not at all. A pair is only acted on by the host when the product
# is also in KX_PRODUCTS (host/kx-deploy.sh); Dental only on test (it has no production mode yet).
for pair in RADIOLOGY DENTAL; do
  a="$(sed -n "s/^${pair}_API_TAG=//p" "$rel/release.env")"; w="$(sed -n "s/^${pair}_WEB_TAG=//p" "$rel/release.env")"
  if { [ -n "$a" ] && [ -z "$w" ]; } || { [ -z "$a" ] && [ -n "$w" ]; }; then echo "${pair}_API_TAG and ${pair}_WEB_TAG must be set together" >&2; exit 65; fi
done
[ "$env_id" != test ] && grep -q '^DENTAL_API_TAG=.' "$rel/release.env" && { echo "dental has no production mode yet (KD_MODE=simulated only): refusing a Dental tag outside test" >&2; exit 65; }
# a release that carries a previously stored registry value is checked too (the stored value could be a display name)
case "$(sed -n 's/^KX_REGISTRY=//p' "$rel/release.env")" in *.*|*/*) ;; *) echo "release.env KX_REGISTRY is not a full registry URL" >&2; exit 65;; esac

# 1b. Pharmacy and Lab sign-in mode and phone link come from the registry (provider_sign_in, provider_phone_link per environment). They travel in release.env and the compose file sets them
# in `environment:`, which wins over the secret bag, so a stale AUTH_MODE in /kx/<env>/<product> can never silently override the registry (ADR-061). Absent = Passport only, no phone link.
emit_all="$(node "$ws/_docs/registry/validate-registry.mjs" --emit env --env "$env_id")"
rv() { printf '%s\n' "$emit_all" | awk -F'\t' -v s="$1" -v k="$2" '$1==s { v=$2; sub(/^[^=]*=/,"",v); split($2,a,"="); if (a[1]==k) { print v; exit } }'; }
for pair in "PHARMACY:kiorly.pharmacies" "LAB:kiorly.labs"; do
  pre="${pair%%:*}"; svc="${pair#*:}"
  m="$(rv "$svc" AUTH_MODE)"; l="$(rv "$svc" OIDC_PHONE_LINK)"
  case "$m" in oidc|both) ;; *) echo "registry gave AUTH_MODE='$m' for $svc in $env_id (oidc or both expected)" >&2; exit 65;; esac
  case "$l" in true|false) ;; *) echo "registry gave OIDC_PHONE_LINK='$l' for $svc in $env_id" >&2; exit 65;; esac
  upsert "${pre}_AUTH_MODE" "$m"; upsert "${pre}_PHONE_LINK" "$l"
done

# 2. URLs come from the registry, never typed: one env file per product (deployment unit)
node "$ws/_docs/registry/validate-registry.mjs" --emit env --env "$env_id" | while IFS=$'\t' read -r svc kv; do
  case "$svc" in kiorex.api|kiorex.webhooks) f=platform;; kiorex.passport) f=passport;; kiorly.pharmacies) f=pharmacy;; kiorly.labs) f=lab;; kiorly.radiology) f=radiology;; kiorly.dental) f=dental;; *) continue;; esac
  echo "$kv" >> "$rel/urls/$f.env"
done
touch "$rel/urls/"{platform,passport,pharmacy,lab}.env
# Radiology / Dental (dormant, G-P1-08): their URL file is required only when the release carries their tags (the registry must then emit their service).
for pair in "RADIOLOGY:radiology" "DENTAL:dental"; do
  grep -q "^${pair%%:*}_API_TAG=." "$rel/release.env" || continue
  [ -s "$rel/urls/${pair#*:}.env" ] || { echo "urls/${pair#*:}.env is empty: add kiorly.${pair#*:} to the URL registry for $env_id before releasing it" >&2; exit 65; }
done
# an empty url file means the registry emitted nothing for that product (typo in the environment, missing services): the containers would start without their host names
for f in platform passport pharmacy lab; do [ -s "$rel/urls/$f.env" ] || { echo "urls/$f.env is empty: the URL registry emitted no values for $f in env $env_id; refusing to release" >&2; exit 65; }; done

# 3. release id and upload (previous release is kept for rollback)
rid="$(date -u +%Y%m%dT%H%M%SZ)-$(cat "$rel/release.env" "$rel/docker-compose.yml" | shasum | cut -c1-8)"; echo "$rid" > "$rel/RELEASE_ID"
echo "release $rid"; sed 's/^/  /' "$rel/release.env"
[ "$dry" = 1 ] && { echo "dry run: nothing uploaded"; exit 0; }
if [ -d "$work/prev" ] && [ -f "$work/prev/RELEASE_ID" ]; then sync_up "$work/prev/" "$(scheme)/releases/previous/"; fi
sync_up "$rel/" "$(scheme)/releases/current/"
trigger apply "$rid"
