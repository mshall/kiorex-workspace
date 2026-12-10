#!/usr/bin/env bash
# Throw-away ISOLATED stack for 41-lab-orders-cross-product.e2e.ts (Laboratory programme, contracts 1.18.0): the REAL Kiorly Clinic :3014 (built from the throw-away clone of branch kiorex),
# the REAL Kiorex API :4004 and the REAL Kiorly Lab :3204, each on its OWN database (kiorly_e2e12 / kiorex_e2e12 / kiorly_lab_e2e12), so no other outbox worker can take its events and no
# shared or live data is touched (never kx-test, never the founder's checkout). The Passport dev IdP (:4400) is only READ (patient and ops tokens): start it with `scripts/up.sh --only=passport`.
#   scripts/lab-orders-stack.sh up | down | drop
# Then: E2E_LAB_ORDERS_STACK=1 E2E_KIORLY_URL=http://localhost:3014 E2E_KIOREX_URL=http://localhost:4004 E2E_LAB_URL=http://localhost:3204 \
#       E2E_DB_MAP="kiorly=kiorly_e2e12,kiorex_platform=kiorex_e2e12,kiorly_lab=kiorly_lab_e2e12" npx vitest run test/41-lab-orders-cross-product.e2e.ts
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOGS="$ROOT/.e2e/logs"; PIDS="$ROOT/.e2e/pids"; mkdir -p "$LOGS" "$PIDS"
export PATH="/Users/postgres/bin:$PATH" PGPASSWORD=postgres
# The Clinic is built and migrated from a THROW-AWAY CLONE, never from the founder's checkout (clinics-management is read-only for every agent: a build there rewrites its node_modules/.prisma and dist).
# `scripts/clinic-clone.sh` creates/refreshes the clone (a local `git clone` of branch kiorex into .e2e/clinic-clone, then `npm ci`). Override with CLINIC_DIR.
CLINIC_DIR="${CLINIC_DIR:-$ROOT/.e2e/clinic-clone}"
case "$(cd "$CLINIC_DIR" 2>/dev/null && pwd -P)" in "") echo "no Clinic clone at $CLINIC_DIR: run scripts/clinic-clone.sh first"; exit 4;; "$(cd "$ROOT/clinics-management" && pwd -P)"|*/kiorly-clinics-management*) echo "refusing to build from the founder's Clinic checkout"; exit 4;; esac
CLINIC_PORT=3014; KIOREX_PORT=4004; LAB_PORT=3204
DBS=(kiorly_e2e12 kiorex_e2e12 kiorly_lab_e2e12)
U() { echo "postgresql://postgres:postgres@127.0.0.1:5433/$1?schema=public&connection_limit=3"; }
port_pid() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1 || true; }
stop_port() { local p; p=$(port_pid "$1"); [ -n "$p" ] && { echo "stopping :$1 ($p)"; kill "$p"; sleep 1; kill -9 "$p" 2>/dev/null || true; } || true; }
psqlx() { psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -tAc "$1"; }

case "${1:-up}" in
down) stop_port $CLINIC_PORT; stop_port $KIOREX_PORT; stop_port $LAB_PORT; exit 0 ;;
drop)
  "$0" down
  for d in "${DBS[@]}"; do psqlx "drop database if exists $d" >/dev/null; done
  rm -rf "$CLINIC_DIR/apps/api/.e2e-dist" "$ROOT/kiorex-platform/apps/api/.e2e-dist" "$ROOT/kiorly-lab/apps/api/.e2e-dist"; exit 0 ;;
up) ;;
*) echo "usage: $0 up|down|drop"; exit 2 ;;
esac

for p in $CLINIC_PORT $KIOREX_PORT $LAB_PORT; do [ -n "$(port_pid $p)" ] && { echo "port $p busy - run '$0 down'"; exit 1; }; done
for d in "${DBS[@]}"; do [ "$(psqlx "select 1 from pg_database where datname='$d'")" = 1 ] || psqlx "create database $d" >/dev/null; done

# --- build to .e2e-dist (the shared dist/ of other agents' running servers is never touched)
(cd "$CLINIC_DIR/apps/api" && DATABASE_URL="$(U kiorly_e2e12)" npx prisma generate >/dev/null && npx tsc -p tsconfig.build.json --outDir .e2e-dist && cp -R dist/assistant .e2e-dist/ 2>/dev/null || true) > "$LOGS/e2e12-build-clinic.log" 2>&1
(cd "$ROOT/kiorex-platform/apps/api" && DATABASE_URL="$(U kiorex_e2e12)" npx prisma generate >/dev/null && npx tsc -p tsconfig.build.json --outDir .e2e-dist) > "$LOGS/e2e12-build-kiorex.log" 2>&1
(cd "$ROOT/kiorly-lab/apps/api" && DATABASE_URL="$(U kiorly_lab_e2e12)" npx prisma generate >/dev/null && npx tsc -p tsconfig.build.json --outDir .e2e-dist) > "$LOGS/e2e12-build-lab.log" 2>&1

# --- migrate + seed (idempotent). A failing migrate/seed is fatal and loud: print the log tail and exit non-zero (never continue with a half-seeded DB).
seed_failed() { echo "!! $1 migrate/seed FAILED - last lines of $2:" >&2; tail -40 "$2" >&2; exit 1; }
(cd "$CLINIC_DIR/apps/api" && DATABASE_URL="$(U kiorly_e2e12)" npx prisma migrate deploy && DATABASE_URL="$(U kiorly_e2e12)" PRISMA_SEED_ENSURE_DEMO_PASSWORDS=true npx tsx prisma/seed.ts) > "$LOGS/e2e12-seed-clinic.log" 2>&1 || seed_failed clinic "$LOGS/e2e12-seed-clinic.log"
(cd "$ROOT/kiorex-platform/apps/api" && set -a && . ./.env.example && set +a && DATABASE_URL="$(U kiorex_e2e12)" KIORLY_LAB_BASE_URL=http://localhost:$LAB_PORT npx prisma migrate deploy && DATABASE_URL="$(U kiorex_e2e12)" KIORLY_LAB_BASE_URL=http://localhost:$LAB_PORT npx tsx prisma/seed.ts) > "$LOGS/e2e12-seed-kiorex.log" 2>&1 || seed_failed kiorex "$LOGS/e2e12-seed-kiorex.log"
(cd "$ROOT/kiorly-lab/apps/api" && DATABASE_URL="$(U kiorly_lab_e2e12)" npx prisma migrate deploy && DEMO_SEED_ALLOWED=true KIORLY_ENV=local KIOREX_BASE_URL=http://localhost:$KIOREX_PORT DATABASE_URL="$(U kiorly_lab_e2e12)" npx tsx src/seed/seed.ts) > "$LOGS/e2e12-seed-lab.log" 2>&1 || seed_failed lab "$LOGS/e2e12-seed-lab.log"

start() { local name=$1 cwd=$2; shift 2; (cd "$cwd" && nohup "$@" > "$LOGS/$name.log" 2>&1 & echo $! > "$PIDS/$name.pid"); }
start e2e12-kiorly "$CLINIC_DIR/apps/api" env NODE_ENV=development JWT_SECRET="$(openssl rand -hex 32)" PORT=$CLINIC_PORT APP_WEB_URL=http://localhost:5174 DATABASE_URL="$(U kiorly_e2e12)" \
  KIOREX_OUTBOX_WEBHOOK_URL="http://localhost:$KIOREX_PORT/api/v1/webhooks/kiorly" KIOREX_OUTBOX_WEBHOOK_SECRET=kx_dev_webhook_secret \
  KIOREX_CONTROL_PLANE_URL="http://localhost:$KIOREX_PORT" KIOREX_FLAGS_PRODUCT_KEY=ff_kiorly-clinic_dev KIOREX_FLAGS_SECRET=ff_dev_secret_change_me \
  KIOREX_OIDC_ISSUER="http://localhost:4400" node --enable-source-maps .e2e-dist/src/main.js
(
  set -a; . "$ROOT/kiorex-platform/apps/api/.env.example"; set +a
  export NODE_ENV=development PORT=$KIOREX_PORT DATABASE_URL="$(U kiorex_e2e12)" JOBS_ENABLED=true PSP_MODE=sandbox-fake MESSAGING_MODE=log AI_PROVIDER=fake \
    KIORLY_BASE_URL="http://localhost:$CLINIC_PORT/marketplace/v1" KIORLY_LAB_BASE_URL="http://localhost:$LAB_PORT" PUBLIC_BASE_URL="http://localhost:$KIOREX_PORT"
  start e2e12-kiorex "$ROOT/kiorex-platform/apps/api" node .e2e-dist/main.js
)
start e2e12-lab "$ROOT/kiorly-lab/apps/api" env NODE_ENV=development KIOREX_PRODUCT_KEY=ff_kiorly-lab_dev KIOREX_PRODUCT_SECRET=ff_dev_secret_change_me KIOREX_FLAGS_URL=http://localhost:$KIOREX_PORT/api/v1/control/v1/flags/snapshot PORT=$LAB_PORT DATABASE_URL="$(U kiorly_lab_e2e12)" AUTH_MODE=dev KIOREX_MODE=real KIOREX_BASE_URL=http://localhost:$KIOREX_PORT OUTBOX_POLL_INTERVAL_MS=1000 node --enable-source-maps .e2e-dist/main.js

wait_ready() { for i in $(seq 1 90); do curl -fs -m3 "$2" >/dev/null 2>&1 && { echo "$1 ready"; return 0; }; sleep 1; done; echo "$1 NOT ready - see $LOGS/$1.log"; return 1; }
wait_ready e2e12-kiorly "http://localhost:$CLINIC_PORT/api/v1/health/ready"
wait_ready e2e12-kiorex "http://localhost:$KIOREX_PORT/api/v1/health/ready"
wait_ready e2e12-lab "http://localhost:$LAB_PORT/api/v1/health/ready"
