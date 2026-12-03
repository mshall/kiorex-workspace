#!/usr/bin/env bash
# Generates the database passwords ON THE HOST the first time (never in tfvars, never in OpenTofu state) and stores them in the
# secret store. Idempotent: an existing secret is never overwritten. Founder-owned secrets (OIDC keys, provider keys) are set by the
# founder with the cloud CLI; see RUNBOOK.md section 4.
. /usr/local/lib/kx/kx-lib.sh
# A database added to KX_DATABASES later (for example radiology and dental on 3 Dec 2026) gets its password added to the EXISTING secret;
# keys already present are never changed. Before this, a present secret made the script exit, so new databases got no password.
json='{}'
if kx_secret_exists postgres; then cur="$(kx_secret_get postgres 2>/dev/null || true)"; [ -n "$cur" ] && jq -e 'type=="object"' >/dev/null 2>&1 <<<"$cur" && json="$cur"; fi
gen() { openssl rand -base64 36 | tr -dc 'A-Za-z0-9' | head -c 40; }
added=""
jq -e 'has("superuser_password")' >/dev/null <<<"$json" || { json="$(jq -c --arg v "$(gen)" '. + {superuser_password:$v}' <<<"$json")"; added="superuser"; }
for db in $KX_DATABASES; do
  jq -e --arg k "${db}_password" 'has($k)' >/dev/null <<<"$json" && continue
  json="$(jq -c --arg k "${db}_password" --arg v "$(gen)" '. + {($k):$v}' <<<"$json")"; added="$added $db"
done
[ -n "$added" ] || { kx_log "postgres secret present, all database passwords set"; exit 0; }
kx_secret_put postgres "$json"
kx_log "generated database passwords for:$added"
