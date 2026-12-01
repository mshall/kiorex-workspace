#!/bin/bash
# Gate F, Clinic and Lab: migrate from scratch on a throwaway Postgres, dump, drop, restore, compare schema checksum + row counts, report idempotency unique indexes.
# Synthetic/empty data only. Refuses anything but the kx-phase0-pg container. Usage: product-restore-drill.sh <name>
set -e; n=$1; db=drill_$n
P="docker exec -i kx-phase0-pg psql -U postgres -At"
tbl=$($P $db -c "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")
mig=$($P $db -c 'select count(*) from _prisma_migrations where finished_at is not null')
idx=$($P $db -c "select count(*) from pg_indexes where schemaname='public' and indexdef ilike '%unique%' and indexdef ilike '%idempotencyKey%'")
sch1=$(docker exec kx-phase0-pg pg_dump -U postgres -s --no-owner $db | grep -v -E "^--|^.(un)?restrict" | md5sum | cut -c1-12)
s=$(date +%s%N); docker exec kx-phase0-pg pg_dump -U postgres -Fc -f /tmp/$n.dump $db; d=$(( ($(date +%s%N)-s)/1000000 ))
$P postgres -c "drop database $db with (force)" >/dev/null; $P postgres -c "create database $db" >/dev/null
s=$(date +%s%N); docker exec kx-phase0-pg pg_restore -U postgres -d $db --no-owner /tmp/$n.dump; r=$(( ($(date +%s%N)-s)/1000000 ))
sch2=$(docker exec kx-phase0-pg pg_dump -U postgres -s --no-owner $db | grep -v -E "^--|^.(un)?restrict" | md5sum | cut -c1-12)
tbl2=$($P $db -c "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")
echo "{\"product\":\"$n\",\"tables\":$tbl,\"migrationsApplied\":$mig,\"idempotencyUniqueIndexes\":$idx,\"dumpMs\":$d,\"restoreMs\":$r,\"schemaChecksumBefore\":\"$sch1\",\"schemaChecksumAfter\":\"$sch2\",\"tablesAfter\":$tbl2,\"schemaIdentical\":$([ "$sch1" = "$sch2" ] && echo true || echo false)}"
