#!/usr/bin/env bash
# Throw-away PRIVATE stack for 58-erx-relay.e2e.ts (eRx relay, 30 Nov 2026): the REAL Kiorly Clinic (:3141), a Kiorex API (:4141) and the REAL Kiorly Pharmacy (:3191), each on its OWN database
# cloned from the shared dev ones (kiorly_e2e_rxr, kiorex_e2e_rxr, kiorly_pharmacy_e2e_rxr; all synthetic dev data). Nothing here touches the shared stack's ports (3010, 4000, 3100, 4400), its outbox
# workers, the founder's checkouts or any live data. Passport is needed ONLY by the patient-choice test (the dev IdP on :4400 signs the patient in; the test skips without it): staff sign in with the local password login and Kiorex events are signed webhooks.
# The Kiorex relay polls every 500 ms (RX_RELAY_POLL_INTERVAL_MS) so retries show up in seconds. No push, no deploy; `drop` removes the clones.
#   scripts/rx-relay-stack.sh up | down | drop | stop-pharmacy | start-pharmacy
# Then: E2E_KIORLY_URL=http://localhost:3141 E2E_KIOREX_URL=http://localhost:4141 E2E_PHARMACY_URL=http://localhost:3191 E2E_DB_MAP="kiorly=kiorly_e2e_rxr,kiorex_platform=kiorex_e2e_rxr,kiorly_pharmacy=kiorly_pharmacy_e2e_rxr" E2E_RX_RELAY_STACK=1 npx vitest run test/58-erx-relay.e2e.ts
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
export PATH="$HOME/.local/node-26/node-v26.13.1-darwin-arm64/bin:/Users/postgres/bin:$PATH" PGPASSWORD=postgres
CLINIC_WT="${CLINIC_WT:-$ROOT/clinics-management}"; KIOREX_WT="${KIOREX_WT:-$ROOT/kiorex-platform}"; PHARMACY_WT="${PHARMACY_WT:-$ROOT/kiorly-pharmacy}"
LOGS="$ROOT/.e2e/logs"; PIDS="$ROOT/.e2e/pids"; mkdir -p "$LOGS" "$PIDS"
CLINIC_PORT=3141; KIOREX_PORT=4141; PHARMACY_PORT=3191
DBS=(kiorly_e2e_rxr kiorex_e2e_rxr kiorly_pharmacy_e2e_rxr)
U() { echo "postgresql://postgres:postgres@127.0.0.1:5433/$1?schema=public&connection_limit=3"; }
port_pid() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1 || true; }
stop_port() { local p; p=$(port_pid "$1"); [ -n "$p" ] && { echo "stopping :$1 ($p)"; kill "$p"; sleep 1; kill -9 "$p" 2>/dev/null || true; } || true; }
psqlx() { psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -tAc "$1"; }
start() { local name=$1 cwd=$2; shift 2; (cd "$cwd" && nohup "$@" > "$LOGS/$name.log" 2>&1 & echo $! > "$PIDS/$name.pid"); }
wait_ready() { for i in $(seq 1 90); do curl -fs -m3 "$2" >/dev/null 2>&1 && { echo "$1 ready"; return 0; }; sleep 1; done; echo "$1 NOT ready - see $LOGS/$1.log"; return 1; }
start_pharmacy() {
  start e2e-rxr-pharmacy "$PHARMACY_WT/apps/api" env NODE_ENV=development PORT=$PHARMACY_PORT DATABASE_URL="$(U kiorly_pharmacy_e2e_rxr)" AUTH_MODE=local KIOREX_MODE=mock OUTBOX_POLL_INTERVAL_MS=1000 SIGNIN_DEFAULT_METHOD=PASSWORD SIGNIN_RATE_PER_IP_PER_MINUTE=100000 \
    node --require @swc-node/register src/main.ts
  wait_ready e2e-rxr-pharmacy "http://localhost:$PHARMACY_PORT/api/v1/health/ready"
}
case "${1:-up}" in
down) stop_port $CLINIC_PORT; stop_port $KIOREX_PORT; stop_port $PHARMACY_PORT; exit 0 ;;
drop) "$0" down; for d in "${DBS[@]}"; do psqlx "drop database if exists $d" >/dev/null; done; rm -rf "$CLINIC_WT/apps/api/.e2e-dist-rxr" "$KIOREX_WT/apps/api/.e2e-dist-rxr"; exit 0 ;;
stop-pharmacy) stop_port $PHARMACY_PORT; exit 0 ;;
start-pharmacy) start_pharmacy; exit 0 ;;
up) ;;
*) echo "usage: $0 up|down|drop|stop-pharmacy|start-pharmacy"; exit 2 ;;
esac
for p in $CLINIC_PORT $KIOREX_PORT $PHARMACY_PORT; do [ -n "$(port_pid $p)" ] && { echo "port $p busy - run '$0 down'"; exit 1; }; done
clone() { local src=$1 dst=$2; [ "$(psqlx "select 1 from pg_database where datname='$dst'")" = 1 ] && return 0; psqlx "create database $dst" >/dev/null; pg_dump -h 127.0.0.1 -p 5433 -U postgres "$src" | psql -q -h 127.0.0.1 -p 5433 -U postgres "$dst" >/dev/null 2>&1; }
clone kiorly kiorly_e2e_rxr; clone kiorex_platform kiorex_e2e_rxr; clone kiorly_pharmacy kiorly_pharmacy_e2e_rxr
fail() { echo "!! $1 FAILED - last lines of $2:" >&2; tail -40 "$2" >&2; exit 1; }
(cd "$CLINIC_WT/apps/api" && DATABASE_URL="$(U kiorly_e2e_rxr)" npx prisma generate >/dev/null && DATABASE_URL="$(U kiorly_e2e_rxr)" npx prisma migrate deploy && npx tsc -p tsconfig.build.json --outDir .e2e-dist-rxr && cp -R dist/assistant .e2e-dist-rxr/ 2>/dev/null || true) > "$LOGS/e2e-rxr-build-clinic.log" 2>&1 || fail clinic "$LOGS/e2e-rxr-build-clinic.log"
(cd "$KIOREX_WT/apps/api" && set -a && . ./.env.example && set +a && DATABASE_URL="$(U kiorex_e2e_rxr)" npx prisma generate >/dev/null && DATABASE_URL="$(U kiorex_e2e_rxr)" npx prisma migrate deploy && npx tsc -p tsconfig.build.json --outDir .e2e-dist-rxr) > "$LOGS/e2e-rxr-build-kiorex.log" 2>&1 || fail kiorex "$LOGS/e2e-rxr-build-kiorex.log"
(cd "$PHARMACY_WT/apps/api" && DATABASE_URL="$(U kiorly_pharmacy_e2e_rxr)" npx prisma generate >/dev/null && DATABASE_URL="$(U kiorly_pharmacy_e2e_rxr)" npx prisma migrate deploy) > "$LOGS/e2e-rxr-build-pharmacy.log" 2>&1 || fail pharmacy "$LOGS/e2e-rxr-build-pharmacy.log"
# the Kiorex registration of the dev pharmacy points at THIS private pharmacy; the pharmacy's dev integration client keeps its own webhook secret (the same secret both sides use)
psql -q -h 127.0.0.1 -p 5433 -U postgres -d kiorex_e2e_rxr -c "update \"PartnerRegistration\" set \"baseUrl\"='http://localhost:$PHARMACY_PORT' where kind='PHARMACY'" >/dev/null
start e2e-rxr-clinic "$CLINIC_WT/apps/api" env NODE_ENV=development PORT=$CLINIC_PORT APP_WEB_URL=http://localhost:5174 DATABASE_URL="$(U kiorly_e2e_rxr)" SIGNIN_DEFAULT_METHOD=PASSWORD \
  KIOREX_OUTBOX_WEBHOOK_URL="http://localhost:$KIOREX_PORT/api/v1/webhooks/kiorly" KIOREX_OUTBOX_WEBHOOK_SECRET=kx_dev_webhook_secret \
  KIOREX_CONTROL_PLANE_URL="http://localhost:$KIOREX_PORT" KIOREX_FLAGS_PRODUCT_KEY=ff_kiorly-clinic_dev KIOREX_FLAGS_SECRET=ff_dev_secret_change_me node --enable-source-maps .e2e-dist-rxr/src/main.js
(
  set -a; . "$KIOREX_WT/apps/api/.env.example"; set +a
  export NODE_ENV=development PORT=$KIOREX_PORT DATABASE_URL="$(U kiorex_e2e_rxr)" JOBS_ENABLED=true PSP_MODE=sandbox-fake MESSAGING_MODE=log AI_PROVIDER=fake RX_RELAY_POLL_INTERVAL_MS=500 \
    KIORLY_BASE_URL="http://localhost:$CLINIC_PORT/marketplace/v1" PUBLIC_BASE_URL="http://localhost:$KIOREX_PORT"
  start e2e-rxr-kiorex "$KIOREX_WT/apps/api" node .e2e-dist-rxr/main.js
)
start_pharmacy
wait_ready e2e-rxr-clinic "http://localhost:$CLINIC_PORT/api/v1/health/ready"
wait_ready e2e-rxr-kiorex "http://localhost:$KIOREX_PORT/api/v1/health/ready"
