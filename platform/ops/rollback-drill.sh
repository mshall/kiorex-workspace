#!/bin/bash
# Gate F rollback drill on the throwaway Postgres (kx-phase0-pg). Synthetic only.
set -e
P="docker exec -i kx-phase0-pg psql -U postgres -At"
s=$(date +%s%N)
docker exec kx-phase0-pg pg_dump -U postgres -Fc -f /tmp/pre.dump phase0
echo "pre-migration snapshot ms: $(( ($(date +%s%N)-s)/1000000 ))"
$P phase0 -c 'alter table "Sale" add column "phase0Probe" text null' >/dev/null   # additive (expand) migration
echo "N-1 code (old column list) can still insert after expand: $($P phase0 -c "insert into \"Sale\"(id,\"orgId\",\"branchId\",\"idempotencyKey\",total,\"soldBy\") values ('rb1','org1','b1','rbk1',1,'u') returning id")"
$P phase0 -c "delete from \"Sale\" where id='rb1'" >/dev/null
s=$(date +%s%N)
$P postgres -c "drop database phase0 with (force)" >/dev/null; $P postgres -c "create database phase0" >/dev/null
docker exec kx-phase0-pg pg_restore -U postgres -d phase0 --no-owner /tmp/pre.dump
echo "rollback by restore ms: $(( ($(date +%s%N)-s)/1000000 ))"
echo "probe column after rollback (expect 0): $($P phase0 -c "select count(*) from information_schema.columns where table_name='Sale' and column_name='phase0Probe'")"
