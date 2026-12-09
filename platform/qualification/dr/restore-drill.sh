#!/bin/bash
# For each product: apply every migration of origin/main to an empty database (migrate from scratch), load a synthetic
# bulk table, checksum every table, pg_dump, DROP DATABASE, pg_restore, checksum again. Measures dump and restore time.
# usage: restore-drill.sh <workspace root> <work dir> [bulk rows]   (needs pg.sh up)
ROOT=$1; W=$2; ROWS=${3:-1000000}; mkdir -p "$W"
P() { docker exec -i kx-qual-pg psql -U postgres -v ON_ERROR_STOP=1 -At "$@"; }
ms() { perl -MTime::HiRes=time -e 'printf "%d\n", time()*1000'; }
fingerprint() { # row count and content hash of every public table, one line each
  P "$1" -c "select tablename from pg_tables where schemaname='public' order by 1" | while read -r t; do
    echo "$t $(P "$1" -c "select count(*)||' '||coalesce(sum(hashtextextended(x::text,0))::text,'0') from public.\"$t\" x" </dev/null)"; done; }
echo "["; first=1
for spec in clinics-management:apps/api kiorex-platform:apps/api kiorly-pharmacy:apps/api kiorly-lab:apps/api kiorly-radiology:apps/api kiorly-dental:apps/dental-api kiorex-account:.; do
  repo=${spec%%:*}; sub=${spec##*:}; db=q_${repo//-/_}; d="$W/$repo"; rm -rf "$d"; mkdir -p "$d"
  mdir=$(git -C "$ROOT/$repo" ls-tree -r --name-only origin/main | grep -m1 -E '(^|/)migrations/[^/]+/migration\.sql$|(^|/)migrations/[^/]+\.sql$' | sed -E 's#(migrations)/.*#\1#')
  [ -z "$mdir" ] && continue
  git -C "$ROOT/$repo" archive origin/main "$mdir" | tar -x -C "$d"
  sha=$(git -C "$ROOT/$repo" rev-parse --short origin/main)
  P postgres -c "drop database if exists $db with (force)" -c "create database $db" >/dev/null
  n=0; err=""
  for f in $(cd "$d/$mdir" && find . -name '*.sql' | sed 's#^\./##' | LC_ALL=C sort); do
    if out=$(P "$db" -q -f - < "$d/$mdir/$f" 2>&1); then n=$((n+1)); else err="$f: $(echo "$out" | grep -m1 ERROR | tr '"\\' "' ")"; break; fi
  done
  P "$db" -q -c "create table qual_bulk(id bigint primary key, tenant text not null, amount_minor bigint not null, note text not null); insert into qual_bulk select g, 'org'||(g%100), g%100000, md5(g::text) from generate_series(1,$ROWS) g; create index on qual_bulk(tenant)" >/dev/null
  fingerprint "$db" > "$d/before.txt"
  size=$(P "$db" -c "select pg_database_size('$db')")
  s=$(ms); docker exec kx-qual-pg pg_dump -U postgres -Fc -f /tmp/$db.dump "$db"; dump=$(( $(ms)-s ))
  P postgres -c "drop database $db with (force)" >/dev/null; P postgres -c "create database $db" >/dev/null
  s=$(ms); docker exec kx-qual-pg pg_restore -U postgres --exit-on-error -d "$db" "/tmp/$db.dump"; rc=$?; restore=$(( $(ms)-s ))
  fingerprint "$db" > "$d/after.txt"
  [ $first = 1 ] || echo ","; first=0
  echo "{\"repo\":\"$repo\",\"sha\":\"$sha\",\"migrationFiles\":$n,\"migrationError\":\"$err\",\"tables\":$(wc -l < "$d/before.txt" | tr -d ' '),\"bulkRows\":$ROWS,\"dbBytes\":$size,\"dumpMs\":$dump,\"restoreMs\":$restore,\"restoreExit\":$rc,\"contentIdentical\":$(cmp -s "$d/before.txt" "$d/after.txt" && echo true || echo false)}"
  P postgres -c "drop database $db with (force)" >/dev/null; docker exec kx-qual-pg rm -f /tmp/$db.dump
done
echo "]"
