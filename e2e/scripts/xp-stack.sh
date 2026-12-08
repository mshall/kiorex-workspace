#!/usr/bin/env bash
# Cross-product (xp) PRIVATE synthetic stack, 2 Dec 2026: Passport, Kiorly Clinic, Kiorex, Kiorly Pharmacy, Kiorly Lab and Kiorly Radiology, each built from a
# THROW-AWAY clone of its repository's ORIGIN tip (never a product agent's working tree, never the founder's checkouts), each on its OWN FRESH database
# (`xp_*`: empty, migrated, then the products' own synthetic demo seeds; no clone of a dev database, so no data of anyone else's run, of kx-test or of the
# live Clinic can be in it). Nothing on the shared stack (:3010 :4000 :4400 :3100 :3200), on :3000 :5173 :5175 or on another private stack is touched.
#
#   scripts/xp-stack.sh src             clone or fast-forward .e2e/xp-src/<repo> to origin/<branch> of each local checkout (fetches origin first), npm ci when the lockfile changed,
#                                       build; writes .e2e/xp-src/manifest.json (repo, ref, sha) for the run report. XP_REF_<REPO>=<sha|ref> pins one repo (e.g. XP_REF_KIOREX_PLATFORM=4a39eb17).
#   scripts/xp-stack.sh up              fresh databases, migrate, seed, wire every stored URL to the private ports, start all six services, wait until ready
#   scripts/xp-stack.sh env             the environment the xp suite needs (eval it)
#   scripts/xp-stack.sh stop <svc> | start <svc>    one service (clinic kiorex pharmacy lab radiology passport): used by the outage tests
#   scripts/xp-stack.sh down            stop everything this script started;   drop   down + drop the xp_* databases (sources are kept)
# Ports: PORT_BASE (default 4950): Passport +0, fake upstream +1, Clinic +2, Kiorex +3, Pharmacy +4, Lab +5, Radiology +6.
# Whole run:  scripts/xp-run.sh  (src, up, suites, report, down)
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"; LOGS="$ROOT/.e2e/logs"; PIDS="$ROOT/.e2e/pids"; SRC="$ROOT/.e2e/xp-src"; mkdir -p "$LOGS" "$PIDS" "$SRC"
export PATH="$HOME/.local/node-26/node-v26.13.1-darwin-arm64/bin:/Users/postgres/bin:$PATH" PGPASSWORD=postgres
TAG=xp; PORT_BASE=${PORT_BASE:-4950}
P_PASSPORT=$PORT_BASE; P_UPSTREAM=$((PORT_BASE+1)); P_CLINIC=$((PORT_BASE+2)); P_KIOREX=$((PORT_BASE+3)); P_PHARMACY=$((PORT_BASE+4)); P_LAB=$((PORT_BASE+5)); P_RAD=$((PORT_BASE+6)); P_DENTAL=$((PORT_BASE+7)); P_PAYFWD=$((PORT_BASE+8))
ALL_PORTS="$P_PASSPORT $P_UPSTREAM $P_CLINIC $P_KIOREX $P_PHARMACY $P_LAB $P_RAD $P_DENTAL $P_PAYFWD"
for p in $ALL_PORTS; do case $p in 3000|5173|5175|3010|4000|4400|3100|3200) echo "refusing shared port $p"; exit 3;; esac; done
# its OWN Postgres cluster (never the shared :5433 one): .e2e/xp-pgdata on XP_PG_PORT (default 5499), trust auth on 127.0.0.1 only
XP_PG_PORT=${XP_PG_PORT:-5499}; XP_PGDATA="$ROOT/.e2e/xp-pgdata"
PSQL="psql -q -h 127.0.0.1 -p $XP_PG_PORT -U postgres"
DB() { echo "postgresql://postgres:postgres@127.0.0.1:$XP_PG_PORT/$1?schema=public&connection_limit=6"; }
ensure_pg() {
  [ -f "$XP_PGDATA/PG_VERSION" ] || initdb -D "$XP_PGDATA" -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
  # UTC: Prisma "createdAt" columns are timestamp WITHOUT time zone holding UTC; a session in the Mac's zone would shift every comparison with now() or to_timestamp()
  pg_ctl -D "$XP_PGDATA" status >/dev/null 2>&1 && { $PSQL -d postgres -c "alter system set timezone = 'UTC'" -c "select pg_reload_conf()" >/dev/null 2>&1 || true; }
  pg_ctl -D "$XP_PGDATA" status >/dev/null 2>&1 || pg_ctl -D "$XP_PGDATA" -l "$LOGS/$TAG-postgres.log" -o "-p $XP_PG_PORT -c listen_addresses=127.0.0.1 -c max_connections=400 -c fsync=off -c timezone=UTC" -w start >/dev/null
}
DBS="kiorly kiorex_platform kiorly_pharmacy kiorly_lab kiorex_account kiorly_radiology kiorly_dental"
IDP_CFG="$ROOT/.e2e/$TAG-idp.json"
port_pid() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1 || true; }
fail() { echo "!! $1 FAILED, last lines of $2:" >&2; tail -40 "$2" >&2; exit 1; }
# repo dir under kiorex-v2 | branch on origin | clone name
REPOS="clinics-management:kiorex kiorex-platform:main kiorly-pharmacy:main kiorly-lab:main kiorly-radiology:main kiorly-dental:main kiorex-account:main"
S() { echo "$SRC/$1"; }

# synthetic secrets of this private stack only (no real credential exists anywhere in it)
# G-XP-01 2b-A: the Passport client-credentials identity of Kiorex (kiorex-platform-service), resolved by Passport and Kiorex from the same env reference; XP_IMAGING_HTTP=off keeps the mock centre
XP_SVC_SECRET="KX_SECRET_PASSPORT_KIOREX_PLATFORM_SERVICE=xp_kx_platform_service_secret_0123456789abcdef"
# supplier order links (contracts 1.43.0): the hub puts the link into the message only on an https product host; synthetic hosts, the harness reads the token from the delivered text
LINK_ENV="COMMS_LINK_BASE_URL_PHARMACY=https://pharmacy.xp.invalid/supplier-orders/ COMMS_LINK_BASE_URL_LAB=https://lab.xp.invalid/supplier-orders/"
IMAGING_ENV="KX_IMAGING_HTTP_ENABLED=$([ "${XP_IMAGING_HTTP:-on}" = on ] && echo true || echo false) PASSPORT_SERVICE_ISSUER=http://localhost:$P_PASSPORT $XP_SVC_SECRET"
RAD_ENV="KIOREX_PASSPORT_MODE=real KIOREX_BASE_URL=http://localhost:$P_KIOREX KIOREX_PARTNER_CLIENT_KEY=kx_rad_xp_dev KIOREX_PARTNER_CLIENT_SECRET=xp_rad_webhook_secret_0123456789abcdef RM_KIOREX_WEBHOOK_URL=http://localhost:$P_KIOREX/api/v1/webhooks/radiology RM_KIOREX_CLIENT_KEY=kx_rad_xp_dev KX_SECRET_RADIOLOGY_WEBHOOK=xp_rad_webhook_secret_0123456789abcdef RM_OUTBOX_INTERVAL_MS=1000 RM_MODE=simulated RM_TOKEN_SECRET=xp_rm_token_secret_0123456789abcdef RM_ATTESTATION_SECRET=xp_rm_attest_secret_0123456789ab RM_IMAGE_SECRET=xp_rm_image_secret_0123456789abcd RM_IDENTITY_KEY=xp_rm_identity_key_0123456789 RM_SECRETS_KEY=eHBfcm1fc2VjcmV0c19rZXlfMzJfYnl0ZXNfbG9uZyE= RM_WORKERS=off RM_INBOX_TICK=off RM_PASSPORT_ISSUER=http://localhost:$P_PASSPORT RM_PARTNER_CLIENT_IDS=kiorex-platform-service RM_PACS_ALLOW_LOOPBACK_HTTP=true"
# Kiorly Pay phase (xp-20..xp-29): `xp-stack.sh pay on` restarts Kiorex and every product WITH the settings below, `pay off` restarts them without, so every other suite
# runs on exactly the configuration it always had. Flags KX_PAY_ORCHESTRATION and KX_PAY_MARKETPLACE_ORCHESTRATED and each product's real Kiorly Pay client exist ONLY
# here (private ports, private database, SIMULATED synthetic provider, synthetic secrets). The control plane accepts only https product callbacks: they go to the
# loopback forwarder (xp-pay-forwarder.mjs, a certificate made for this stack, trusted by Kiorex through NODE_EXTRA_CA_CERTS), which relays the bytes unchanged.
PAY_STATE="$ROOT/.e2e/$TAG-pay-phase"; TLS="$ROOT/.e2e/$TAG-tls"
XP_PAY_CB=xp_kiorly_pay_callback_secret_0123456789abcdef
pay_on() { [ -f "$PAY_STATE" ]; }
PAY_KX="KX_PAY_ORCHESTRATION=true KX_PAY_MARKETPLACE_ORCHESTRATED=true SYNTHETIC_PSP_SECRET=xp_synthetic_psp_secret_0123456789abcdef KX_XP_PAY_CB_SECRET=$XP_PAY_CB NODE_EXTRA_CA_CERTS=$TLS/cert.pem GROWTH_CONFIG_DAILY_VERSION_BUDGET=500"
PAY_COMMON="KIORLY_PAY_API_URL=http://localhost:$P_KIOREX KIORLY_PAY_PRODUCT_SECRET=ff_dev_secret_change_me KIORLY_PAY_CALLBACK_SECRET=$XP_PAY_CB KIORLY_PAY_SAAS_ORG_ID=xp_kiorly_saas"
PAY_CLINIC="KIORLY_PROVIDER_MODE_PSP=real KIORLY_PAY_PRODUCT_KEY=ff_kiorly-clinic_dev KIORLY_PAY_TOKEN_CHARGE=true $PAY_COMMON"
PAY_PHARMACY="PAYMENT_MODE=real BILLING_MODE=real KIORLY_PAY_PRODUCT_KEY=ff_kiorly-pharmacy_dev KIORLY_PAY_TILL_WAIT_MS=8000 KIORLY_PAY_RETURN_URL=https://pharmacy.xp.invalid $PAY_COMMON"
PAY_LAB="PAYMENT_MODE=real BILLING_MODE=real KIORLY_PAY_PRODUCT_KEY=ff_kiorly-lab_dev KIORLY_PAY_RETURN_URL=https://lab.xp.invalid $PAY_COMMON"
PAY_RAD="KIOREX_PAY_URL=http://localhost:$P_KIOREX KIOREX_PAY_PRODUCT_KEY=ff_kiorly-radiology_dev KX_SECRET_PAY_PRODUCT=ff_dev_secret_change_me KX_SECRET_PAY_CALLBACK=$XP_PAY_CB"
PAY_DENTAL="KIOREX_PAY_URL=http://localhost:$P_KIOREX KIOREX_PAY_PRODUCT_KEY=ff_kiorly-dental_dev KX_SECRET_PAY_PRODUCT=ff_dev_secret_change_me KX_SECRET_PAY_CALLBACK=$XP_PAY_CB"
payenv() { pay_on && echo "$1" || true; }
tls_cert() { [ -f "$TLS/cert.pem" ] && return 0; mkdir -p "$TLS"; openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" -keyout "$TLS/key.pem" -out "$TLS/cert.pem" >/dev/null 2>&1; }
# each service first reads its committed .env.example (development defaults, no real secret), then the explicit env of its command line wins
start() { local name=$1 cwd=$2; shift 2; (cd "$cwd" && { [ -f .env.example ] && { set -a; . ./.env.example; set +a; } || true; } && exec nohup "$@" >> "$LOGS/$TAG-$name.log" 2>&1) & echo $! > "$PIDS/$TAG-$name.pid"; }
wait_ready() { for i in $(seq 1 150); do curl -fs -m3 "$2" >/dev/null 2>&1 && { echo "$1 ready"; return 0; }; sleep 1; done; echo "$1 NOT ready - see $LOGS/$TAG-$1.log"; return 1; }

# XP_PROD=1: the four Nest APIs boot with NODE_ENV=production (the production checks of 30-security), with the same synthetic production settings as sec-stack.sh
MODE_ENV=development; HEALTH=ready; CLINIC_SIGNIN=PASSWORD; PROD_CLINIC=""; PROD_KIOREX=""; PROD_PARTNER=""
if [ "${XP_PROD:-0}" = 1 ]; then
  MODE_ENV=production; HEALTH=live; CLINIC_SIGNIN=PASSPORT
  JWT_FILE="$ROOT/.e2e/$TAG-prod-jwt"; [ -f "$JWT_FILE" ] || openssl rand -hex 32 > "$JWT_FILE"
  PROD_CLINIC="SWAGGER_ENABLED= JWT_SECRET=$(cat "$JWT_FILE")"
  PROD_KIOREX="PARTNER_LEAD_SIGNING_SECRET=0123456789abcdef0123456789abcdef01 RX_VERIFY_HMAC_SECRET=xp-stack-synthetic-rx-verify-0123456789abcdef ALLOW_INSECURE_DEFAULT_SECRETS=true"
  PROD_PARTNER="SWAGGER_ENABLED="
fi
start_svc() {
  case $1 in
  passport) start passport "$(S kiorex-account)/apps/dev-idp" env NODE_ENV=development PORT=$P_PASSPORT KX_FAKE_UPSTREAM_PORT=$P_UPSTREAM KX_IDP_CONFIG="$IDP_CFG" $XP_SVC_SECRET DATABASE_URL="$(DB ${TAG}_kiorex_account)" npx tsx src/index.ts
    wait_ready passport "http://localhost:$P_PASSPORT/.well-known/openid-configuration" ;;
  clinic) start clinic "$(S clinics-management)/apps/api" env NODE_ENV=$MODE_ENV $PROD_CLINIC SIGNIN_DEFAULT_METHOD=$CLINIC_SIGNIN PORT=$P_CLINIC OUTBOX_POLL_INTERVAL_MS=1000 APP_WEB_URL=http://localhost:5174 DATABASE_URL="$(DB ${TAG}_kiorly)" \
      KIOREX_OUTBOX_WEBHOOK_URL="http://localhost:$P_KIOREX/api/v1/webhooks/kiorly" KIOREX_OUTBOX_WEBHOOK_SECRET=kx_dev_webhook_secret \
      KIOREX_CONTROL_PLANE_URL="http://localhost:$P_KIOREX" KIOREX_FLAGS_PRODUCT_KEY=ff_kiorly-clinic_dev KIOREX_FLAGS_SECRET=ff_dev_secret_change_me \
      KIOREX_OIDC_ISSUER="http://localhost:$P_PASSPORT" KIOREX_PASSPORT_MODE=real ${XP_IDENTITY_OUTBOX:+PATIENT_IDENTITY_EVENTS_OUTBOX=$XP_IDENTITY_OUTBOX} KIOREX_COMMS_URL=http://localhost:$P_KIOREX KIOREX_COMMS_SECRET=ff_dev_secret_change_me KIOREX_COMMS_PRODUCT_KEY=ff_kiorly-clinic_dev KIOREX_COMMS_CALLBACK_SECRET=xp_comms_callback_secret_0123456789abcdef $(payenv "$PAY_CLINIC") node --enable-source-maps dist/src/main.js
    wait_ready clinic "http://localhost:$P_CLINIC/api/v1/health/$HEALTH" ;;
  kiorex) start kiorex "$(S kiorex-platform)/apps/api" env NODE_ENV=$MODE_ENV $PROD_KIOREX PORT=$P_KIOREX OUTBOX_POLL_INTERVAL_MS=1000 RX_RELAY_POLL_INTERVAL_MS=500 DATABASE_URL="$(DB ${TAG}_kiorex_platform)" JOBS_ENABLED=true PSP_MODE=sandbox-fake MESSAGING_MODE=log AI_PROVIDER=fake \
      IMPORT_TARGET_MODE=kiorly SANDBOX_PAYMENTS_ALLOWED=true OIDC_ISSUER="http://localhost:$P_PASSPORT" KIORLY_BASE_URL="http://localhost:$P_CLINIC/marketplace/v1" \
      KIORLY_PHARMACY_BASE_URL="http://localhost:$P_PHARMACY" KIORLY_LAB_BASE_URL="http://localhost:$P_LAB" KIOREX_PAY_LINK_BASE_URL="http://localhost:$P_KIOREX/api/v1/pay/links" PUBLIC_BASE_URL="http://localhost:$P_KIOREX" \
      XP_COMMS_CALLBACK_SECRET=xp_comms_callback_secret_0123456789abcdef XP_COMMS_CALLBACK_SECRET_PHARMACY=ff_dev_secret_change_me $IMAGING_ENV $LINK_ENV $(payenv "$PAY_KX") node --enable-source-maps dist/main.js
    wait_ready kiorex "http://localhost:$P_KIOREX/api/v1/health/$HEALTH" ;;
  pharmacy) start pharmacy "$(S kiorly-pharmacy)/apps/api" env NODE_ENV=$MODE_ENV $PROD_PARTNER PORT=$P_PHARMACY DATABASE_URL="$(DB ${TAG}_kiorly_pharmacy)" AUTH_MODE=local AUTH_ACCEPT_PASSPORT=true OIDC_ISSUER="http://localhost:$P_PASSPORT" \
      KIOREX_PRODUCT_KEY=ff_kiorly-pharmacy_dev KIOREX_COMMS_BASE_URL=http://localhost:$P_KIOREX KIOREX_COMMS_PRODUCT_KEY=ff_kiorly-pharmacy_dev KIOREX_COMMS_SECRET=ff_dev_secret_change_me SIGNIN_DEFAULT_METHOD=PASSWORD SIGNIN_RATE_PER_IP_PER_MINUTE=100000 $PARTNER_ENV $(payenv "$PAY_PHARMACY") node --enable-source-maps dist/main.js
    wait_ready pharmacy "http://localhost:$P_PHARMACY/api/v1/health/$HEALTH" ;;
  lab) start lab "$(S kiorly-lab)/apps/api" env NODE_ENV=$MODE_ENV $PROD_PARTNER PORT=$P_LAB PUBLIC_BASE_URL=http://localhost:5193 DATABASE_URL="$(DB ${TAG}_kiorly_lab)" AUTH_MODE=dev AUTH_ACCEPT_PASSPORT=true KIOREX_OIDC_ISSUER="http://localhost:$P_PASSPORT" \
      KIOREX_PRODUCT_KEY=ff_kiorly-lab_dev KIOREX_COMMS_URL=http://localhost:$P_KIOREX KIOREX_COMMS_PRODUCT_KEY=ff_kiorly-lab_dev KIOREX_COMMS_REQUEST_SECRET=ff_dev_secret_change_me KIOREX_COMMS_CALLBACK_SECRETS=xp_comms_callback_secret_0123456789abcdef KIOREX_WEBHOOK_URL="http://localhost:$P_KIOREX/api/v1/webhooks/kiorly" LAB_CLINIC_EVENTS=${XP_LAB_CLINIC_EVENTS:-on} SIGNIN_DEFAULT_METHOD=PASSWORD $PARTNER_ENV $(payenv "$PAY_LAB") node --enable-source-maps dist/main.js
    wait_ready lab "http://localhost:$P_LAB/api/v1/health/$HEALTH" ;;
  radiology) start radiology "$(S kiorly-radiology)/apps/api" env NODE_ENV=development PORT=$P_RAD DATABASE_URL="$(DB ${TAG}_kiorly_radiology)" RM_PUBLIC_BASE_URL="http://localhost:$P_RAD" $RAD_ENV $(payenv "$PAY_RAD") node src/main.ts
    wait_ready radiology "http://localhost:$P_RAD/v1/auth/dev-orgs" ;;
  # Kiorly Dental (kiorly-dental/apps/dental-api, own repository since ADR-107, its own schema on its own database, migrates on boot): in-process imaging and messaging simulators only
  dental) start dental "$(S kiorly-dental)/apps/dental-api" env NODE_ENV=development KD_MODE=simulated KX_ENV=dev PORT=$P_DENTAL DATABASE_URL="$(DB ${TAG}_kiorly_dental)" KD_TOKEN_SECRET=xp_kd_token_secret_0123456789abcdef0123 $(payenv "$PAY_DENTAL") node src/main.ts
    wait_ready dental "http://localhost:$P_DENTAL/v1/auth/dev-orgs" ;;
  payfwd) tls_cert; start payfwd "$ROOT/e2e" env XP_PAY_FORWARDER_LOG="$LOGS/$TAG-payfwd-requests.log" node scripts/xp-pay-forwarder.mjs $P_PAYFWD "$TLS/key.pem" "$TLS/cert.pem" clinic=http://localhost:$P_CLINIC pharmacy=http://localhost:$P_PHARMACY lab=http://localhost:$P_LAB radiology=http://localhost:$P_RAD dental=http://localhost:$P_DENTAL
    for i in $(seq 1 30); do [ -n "$(port_pid $P_PAYFWD)" ] && { echo "payfwd ready"; break; }; sleep 0.5; done ;;
  *) echo "unknown service $1"; exit 2 ;;
  esac
}
# Radiology PACS (ADR-105) against a LOCAL Orthanc pair of this stack only (names and ports of its own, never the Radiology suite's kx-orthanc-*): an archive with DICOMweb
# and a second Orthanc acting as the modality (real C-STORE). Images must already be on this machine (--pull never: nothing is downloaded); without Docker or the
# image the PACS suite is skipped and says so. Synthetic DICOM only; loopback HTTP only.
PACS_IMG="${XP_ORTHANC_IMAGE:-orthancteam/orthanc:latest}"
pacs_up() {
  command -v docker >/dev/null 2>&1 && docker image inspect "$PACS_IMG" >/dev/null 2>&1 || { echo "note: no Docker or no local $PACS_IMG: the PACS suite will be skipped"; return 0; }
  pacs_down
  local common=(-e ORTHANC__AUTHENTICATION_ENABLED=true -e 'ORTHANC__REGISTERED_USERS={"kx":"kx-test-pass"}' -e ORTHANC__DICOM_WEB__ENABLE=true -e ORTHANC__DICOM_WEB__ROOT=/dicom-web/ -e ORTHANC__OVERWRITE_INSTANCES=false)
  docker network create xp-pacs >/dev/null 2>&1 || true
  docker run -d --pull never --name xp-orthanc-archive --network xp-pacs -p 127.0.0.1:18144:8042 "${common[@]}" "$PACS_IMG" >/dev/null
  docker run -d --pull never --name xp-orthanc-modality --network xp-pacs -p 127.0.0.1:18145:8042 "${common[@]}" -e ORTHANC__DICOM_AET=XPMODALITY -e 'ORTHANC__DICOM_MODALITIES={"archive":["ORTHANC","xp-orthanc-archive",4242]}' "$PACS_IMG" >/dev/null
  for p in 18144 18145; do for i in $(seq 1 60); do curl -fs -u kx:kx-test-pass "http://127.0.0.1:$p/system" >/dev/null 2>&1 && break; sleep 1; done; done
  echo "pacs: local Orthanc archive :18144, modality :18145"
}
pacs_down() { command -v docker >/dev/null 2>&1 || return 0; docker rm -f xp-orthanc-archive xp-orthanc-modality >/dev/null 2>&1 || true; docker network rm xp-pacs >/dev/null 2>&1 || true; }
port_of() { case $1 in passport) echo $P_PASSPORT;; clinic) echo $P_CLINIC;; kiorex) echo $P_KIOREX;; pharmacy) echo $P_PHARMACY;; lab) echo $P_LAB;; radiology) echo $P_RAD;; dental) echo $P_DENTAL;; payfwd) echo $P_PAYFWD;; esac; }
stop_svc() { local p pid; p=$(port_of "$1"); pid=$(port_pid "$p"); [ -z "$pid" ] && return 0; kill "$pid" 2>/dev/null || true; for i in $(seq 1 20); do [ -z "$(port_pid "$p")" ] && return 0; sleep 0.5; done; kill -9 "$pid" 2>/dev/null || true; }
PARTNER_ENV="KIOREX_MODE=real KIOREX_BASE_URL=http://localhost:$P_KIOREX FLAGS_POLL_ENABLED=true FLAGS_POLL_INTERVAL_MS=1500 KIOREX_FLAGS_URL=http://localhost:$P_KIOREX/api/v1/control/v1/flags/snapshot KIOREX_PRODUCT_SECRET=ff_dev_secret_change_me OUTBOX_POLL_INTERVAL_MS=1000"

case "${1:-}" in
  env)
    cat <<EOF
export E2E_PASSPORT_URL=http://localhost:$P_PASSPORT E2E_KIORLY_URL=http://localhost:$P_CLINIC E2E_KIOREX_URL=http://localhost:$P_KIOREX E2E_PHARMACY_URL=http://localhost:$P_PHARMACY E2E_LAB_URL=http://localhost:$P_LAB E2E_RADIOLOGY_URL=http://localhost:$P_RAD E2E_DENTAL_URL=http://localhost:$P_DENTAL E2E_PAYFWD_URL=https://localhost:$P_PAYFWD
export E2E_DB_MAP=kiorex_platform=${TAG}_kiorex_platform,kiorly=${TAG}_kiorly,kiorly_pharmacy=${TAG}_kiorly_pharmacy,kiorly_lab=${TAG}_kiorly_lab,kiorex_account=${TAG}_kiorex_account,kiorly_radiology=${TAG}_kiorly_radiology,kiorly_dental=${TAG}_kiorly_dental
export KX_LOCAL_TOTP_FILE=$SRC/kiorex-account/.local/totp-secrets.json E2E_PG_PORT=$XP_PG_PORT E2E_PASSPORT_LOG=$LOGS/$TAG-passport.log E2E_OPS_CACHE=$ROOT/e2e/.cache/ops-login-$TAG.json E2E_XP_STACK=1 E2E_STACK_SCRIPT=xp-stack.sh E2E_XP_MANIFEST=$SRC/manifest.json
export PATH="$HOME/.local/node-26/node-v26.13.1-darwin-arm64/bin:\$PATH"
EOF
    [ "${XP_PROD:-0}" = 1 ] && echo "export E2E_SEC_STACK=1 E2E_XP_PROD=1"
    curl -fs -m3 -u kx:kx-test-pass http://127.0.0.1:18144/system >/dev/null 2>&1 && curl -fs -m3 -u kx:kx-test-pass http://127.0.0.1:18145/system >/dev/null 2>&1 && echo "export E2E_XP_PACS=1"
    exit 0 ;;
  stop) stop_svc "${2:?service}"; exit 0 ;;
  # Kiorly Pay phase: restart Kiorex and the products with (on) or without (off) the Kiorly Pay settings; databases and every other setting unchanged
  pay)
    case "${2:?on|off}" in on) : > "$PAY_STATE";; off) rm -f "$PAY_STATE";; *) echo "usage: $0 pay on|off"; exit 2;; esac
    for s in kiorex clinic pharmacy lab radiology dental; do stop_svc $s; done
    for s in kiorex clinic pharmacy lab radiology dental; do start_svc $s; done
    echo "kiorly pay phase: ${2}"; exit 0 ;;
  start) [ -n "$(port_pid "$(port_of "${2:?service}")")" ] && exit 0; start_svc "$2"; exit 0 ;;
  down)
    for f in "$PIDS"/$TAG-*.pid; do [ -f "$f" ] && kill "$(cat "$f")" 2>/dev/null || true; rm -f "$f"; done
    for p in $ALL_PORTS; do pid=$(port_pid $p); [ -n "$pid" ] && { kill "$pid" 2>/dev/null || true; }; done; sleep 2
    for p in $ALL_PORTS; do pid=$(port_pid $p); [ -n "$pid" ] && kill -9 "$pid" 2>/dev/null || true; done
    pacs_down; rm -f "$ROOT/e2e/.cache/ops-login-$TAG.json" "$PAY_STATE"; exit 0 ;;
  drop) "$0" down; pg_ctl -D "$XP_PGDATA" status >/dev/null 2>&1 && { for d in $DBS; do $PSQL -d postgres -c "drop database if exists ${TAG}_$d" 2>/dev/null || true; done; pg_ctl -D "$XP_PGDATA" -m fast stop >/dev/null; }; rm -f "$IDP_CFG"; exit 0 ;;
  src)
    echo '{ "createdAt": "'"$(date -u +%FT%TZ)"'", "repos": [' > "$SRC/manifest.json.tmp"; first=1
    for spec in $REPOS; do
      repo=${spec%%:*}; br=${spec##*:}; local_repo="$ROOT/$repo"; dst="$(S $repo)"
      git -C "$local_repo" fetch -q origin "$br" 2>/dev/null || echo "warn: fetch $repo failed, using the last fetched origin/$br"
      var="XP_REF_$(echo "$repo" | tr 'a-z-' 'A-Z_')"; ref="${!var:-refs/remotes/origin/$br}"
      sha=$(git -C "$local_repo" rev-parse "$ref^{commit}")
      [ -d "$dst/.git" ] || { git clone -q --no-hardlinks --no-checkout "$local_repo" "$dst"; git -C "$dst" remote remove origin; }
      before=$(git -C "$dst" rev-parse -q --verify HEAD:package-lock.json 2>/dev/null || echo none)
      git -C "$dst" fetch -q "$local_repo" "$sha" && git -C "$dst" checkout -q --detach -f "$sha" && git -C "$dst" clean -qfdx -e node_modules -e dist -e '*/node_modules' >/dev/null
      after=$(git -C "$dst" rev-parse HEAD:package-lock.json)
      if [ "$before" != "$after" ] || [ ! -d "$dst/node_modules" ]; then echo "npm ci $repo"; (cd "$dst" && npm ci --no-audit --no-fund --ignore-scripts) > "$LOGS/$TAG-npm-$repo.log" 2>&1 || fail "npm ci $repo" "$LOGS/$TAG-npm-$repo.log"; fi
      [ $first = 1 ] && first=0 || echo ',' >> "$SRC/manifest.json.tmp"
      printf '{ "repo": "%s", "ref": "%s", "sha": "%s", "subject": %s }' "$repo" "$ref" "$sha" "$(git -C "$dst" log -1 --format=%s | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.stringify(s.trim())))')" >> "$SRC/manifest.json.tmp"
    done
    echo '] }' >> "$SRC/manifest.json.tmp"; mv "$SRC/manifest.json.tmp" "$SRC/manifest.json"
    # builds (inside the throw-away clones only; prisma generate only needs a syntactically valid URL)
    export DATABASE_URL="$(DB ${TAG}_kiorly)"
    # Prefer workspace-local CLIs via PATH so npx never fetches Prisma 8 from the registry.
    (cd "$(S clinics-management)" && npm run build -w @kiorly/field-visit && PATH="$(S clinics-management)/node_modules/.bin:$PATH" npm exec -w api -- prisma generate && PATH="$(S clinics-management)/node_modules/.bin:$PATH" npm exec -w api -- nest build) > "$LOGS/$TAG-build-clinic.log" 2>&1 || fail "clinic build" "$LOGS/$TAG-build-clinic.log"
    (cd "$(S kiorex-platform)/apps/api" && PATH="$(S kiorex-platform)/node_modules/.bin:$(S kiorex-platform)/apps/api/node_modules/.bin:$PATH" npm exec -- prisma generate && npm run build) > "$LOGS/$TAG-build-kiorex.log" 2>&1 || fail "kiorex build" "$LOGS/$TAG-build-kiorex.log"
    (cd "$(S kiorly-pharmacy)/apps/api" && PATH="$(S kiorly-pharmacy)/node_modules/.bin:$(S kiorly-pharmacy)/apps/api/node_modules/.bin:$PATH" npm exec -- prisma generate && npm run build) > "$LOGS/$TAG-build-pharmacy.log" 2>&1 || fail "pharmacy build" "$LOGS/$TAG-build-pharmacy.log"
    (cd "$(S kiorly-lab)/apps/api" && PATH="$(S kiorly-lab)/node_modules/.bin:$(S kiorly-lab)/apps/api/node_modules/.bin:$PATH" npm exec -- prisma generate && npm run build) > "$LOGS/$TAG-build-lab.log" 2>&1 || fail "lab build" "$LOGS/$TAG-build-lab.log"
    cat "$SRC/manifest.json"; exit 0 ;;
  up) ;;
  *) echo "usage: $0 src | up | env | stop <svc> | start <svc> | down | drop"; exit 2 ;;
esac

[ -f "$SRC/manifest.json" ] || { echo "run '$0 src' first"; exit 1; }
for p in $ALL_PORTS; do [ -n "$(port_pid $p)" ] && { echo "port $p busy - run '$0 down' first"; exit 1; }; done

ensure_pg
# ---- 1. FRESH databases: empty, migrated, then the products' own synthetic seeds (idempotent; demo passwords only on this private stack)
for d in $DBS; do $PSQL -d postgres -c "drop database if exists ${TAG}_$d" -c "create database ${TAG}_$d" >/dev/null; done
(cd "$(S kiorex-platform)/apps/api" && set -a && . ./.env.example && set +a && DATABASE_URL="$(DB ${TAG}_kiorex_platform)" npm exec -- prisma migrate deploy && DATABASE_URL="$(DB ${TAG}_kiorex_platform)" npx ts-node --transpile-only prisma/seed.ts) > "$LOGS/$TAG-seed-kiorex.log" 2>&1 || fail "kiorex migrate/seed" "$LOGS/$TAG-seed-kiorex.log"
(cd "$(S clinics-management)/apps/api" && DATABASE_URL="$(DB ${TAG}_kiorly)" npm exec -- prisma migrate deploy && DATABASE_URL="$(DB ${TAG}_kiorly)" PRISMA_SEED_ENSURE_DEMO_PASSWORDS=true npx tsx prisma/seed.ts && DATABASE_URL="$(DB ${TAG}_kiorly)" npx tsx prisma/nurse-demo.seed.ts && DATABASE_URL="$(DB ${TAG}_kiorly)" DEMO_SEED_ALLOWED=true npx tsx prisma/demo/seed-demo.ts) > "$LOGS/$TAG-seed-clinic.log" 2>&1 || fail "clinic migrate/seed" "$LOGS/$TAG-seed-clinic.log"
(cd "$(S kiorly-pharmacy)/apps/api" && DATABASE_URL="$(DB ${TAG}_kiorly_pharmacy)" npm exec -- prisma migrate deploy && DATABASE_URL="$(DB ${TAG}_kiorly_pharmacy)" KIOREX_BASE_URL=http://localhost:$P_KIOREX DEMO_SEED_ALLOWED=true node --require @swc-node/register prisma/seed.ts) > "$LOGS/$TAG-seed-pharmacy.log" 2>&1 || fail "pharmacy migrate/seed" "$LOGS/$TAG-seed-pharmacy.log"
(cd "$(S kiorly-lab)/apps/api" && DATABASE_URL="$(DB ${TAG}_kiorly_lab)" npm exec -- prisma migrate deploy && DEMO_SEED_ALLOWED=true KIORLY_ENV=local KIOREX_BASE_URL=http://localhost:$P_KIOREX DATABASE_URL="$(DB ${TAG}_kiorly_lab)" npx tsx src/seed/seed.ts) > "$LOGS/$TAG-seed-lab.log" 2>&1 || fail "lab migrate/seed" "$LOGS/$TAG-seed-lab.log"
# every stored URL points at the private ports (the Kiorex seed writes the shared default ports into the dev partner registrations)
$PSQL -d ${TAG}_kiorex_platform -c "update \"PartnerRegistration\" set \"baseUrl\" = case when kind = 'PHARMACY' then 'http://localhost:$P_PHARMACY' when kind in ('LAB','LAB_NURSE') then 'http://localhost:$P_LAB' else \"baseUrl\" end" \
  -c "update \"ProductRegistration\" set \"webhookUrl\" = 'http://localhost:$P_CLINIC/api/v1/feature-flags/kiorex/changed' where product = 'kiorly-clinic'" >/dev/null 2>&1 || true
# results must not depend on the time of day: on this private database only, an ACTIVE MESSAGING_CHANNELS version (labelled fixture, "not a human approval") with an empty quiet
# window (start = end, which the hub reads as "never quiet"); the rest of the payload comes from the code defaults. Quiet-hours scheduling is unit-tested in the platform.
$PSQL -d ${TAG}_kiorex_platform -c "set session_replication_role = replica; insert into \"GrowthConfigVersion\"(id, kind, scope, \"scopeId\", version, status, payload, \"schemaVersion\", \"effectiveFrom\", \"createdBy\", \"createdAt\", \"approvedBy\", \"approvedAt\", ticket, reason, checksum) values ('xp_msg_quiet_fixture', 'MESSAGING_CHANNELS', 'GLOBAL', '', 1, 'ACTIVE', '{\"quietHours\": {\"start\": \"00:00\", \"end\": \"00:00\", \"timezone\": \"Africa/Cairo\"}}'::jsonb, 1, now() - interval '1 day', 'xp-stack', now(), 'xp-private-stack-fixture (not a human approval)', now(), 'XP-PRIVATE-STACK-FIXTURE', 'time-of-day independent e2e', 'xp-fixture') on conflict do nothing" >/dev/null 2>&1 || echo "note: messaging quiet-window fixture not applied (results may depend on the time of day)"
$PSQL -d ${TAG}_kiorly_pharmacy -c "update \"IntegrationClient\" set \"kiorexBaseUrl\" = 'http://localhost:$P_KIOREX' where \"kiorexBaseUrl\" like 'http://localhost:%'" >/dev/null 2>&1 || true
$PSQL -d ${TAG}_kiorly_lab -c "update \"IntegrationClient\" set \"kiorexBaseUrl\" = 'http://localhost:$P_KIOREX' where \"kiorexBaseUrl\" like 'http://localhost:%'" >/dev/null 2>&1 || true

# ---- 2. private Passport: committed idp.json with every local URL moved to the private ports
sed -e "s#localhost:3010#localhost:$P_CLINIC#g" -e "s#localhost:3100#localhost:$P_PHARMACY#g" -e "s#localhost:3200#localhost:$P_LAB#g" -e "s#localhost:4000#localhost:$P_KIOREX#g" -e "s#localhost:4400#localhost:$P_PASSPORT#g" -e "s#localhost:4401#localhost:$P_UPSTREAM#g" "$(S kiorex-account)/config/idp.json" > "$IDP_CFG"

# ---- 3. start (Radiology migrates its own schema on boot; the xp suite onboards its own synthetic imaging centre through the API)
[ "${XP_PROD:-0}" = 1 ] || pacs_up
rm -f "$PAY_STATE"
for s in passport kiorex clinic pharmacy lab radiology dental payfwd; do start_svc $s; done

echo "xp stack: passport :$P_PASSPORT clinic :$P_CLINIC kiorex :$P_KIOREX pharmacy :$P_PHARMACY lab :$P_LAB radiology :$P_RAD dental :$P_DENTAL pay-forwarder :$P_PAYFWD (sources: $SRC/manifest.json)"
