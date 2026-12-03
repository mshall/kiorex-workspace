#!/bin/bash
# Gate F restore drill on kx-test: scratch databases only (drill_<db>), dropped at the end. Prints counts and timings only, never row contents.
# Runs ON the kx-test host (as root, via SSM). The host role can write the backup bucket but not read it (by design), so the operator
# creates /root/kx-drill.urls first, one line per database: "<db> <dump LastModified> <presigned URL>", from a laptop:
#   for d in platform passport pharmacy lab; do k=dumps/test/$d/$DAY.sql.gz; echo "$d $(aws s3api head-object --bucket kx-test-backups-<acct> --key $k \
#     --query LastModified --output text) $(aws s3 presign s3://kx-test-backups-<acct>/$k --expires-in 900)"; done
# Each dump is restored into drill_<db> owned by the app role, brought to the deployed schema with the product's own migration tool,
# compared with live (schema checksum, per-table row counts), then dropped. Results: platform/ops/results/kxtest-restore-drill-*.txt
set -u; DAY=2026-12-03; W=/srv/kx/drill; mkdir -p $W; PG="docker exec -i kx-test-postgres-1 psql -U postgres -v ON_ERROR_STOP=1 -q"
ts(){ date +%s.%N; }; el(){ awk "BEGIN{printf \"%.1f\", $2-$1}"; }
CNT="select table_name||' '||(xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1"
schema(){ docker exec kx-test-postgres-1 pg_dump -U postgres -s --no-owner -d "$1" | grep -v '^--' | grep -v '^\\\(un\)\?restrict' | grep -v '^$' | md5sum | cut -c1-12; }
declare -A CFG=([platform]="" [pharmacy]="--config /opt/prisma/prisma.config.mjs" [lab]="--config /opt/prisma/prisma.config.mjs"); declare -A C=([platform]=platform-api-1 [pharmacy]=pharmacy-api-1 [lab]=lab-api-1 [passport]=passport-1)
for d in platform passport pharmacy lab; do
  s=drill_$d; c=kx-test-${C[$d]}; echo "=== $d"
  dumpt=$(awk -v d=$d '$1==d{print $2}' /root/kx-drill.urls); url=$(awk -v d=$d '$1==d{print $3}' /root/kx-drill.urls)
  t0=$(ts); curl -sf -o $W/$d.sql.gz "$url" || echo "download failed"; t1=$(ts)
  au=$(docker exec $c printenv DATABASE_URL | sed -E 's#^[a-z]+://([^:]+):.*#\1#')
  $PG -c "drop database if exists $s" -c "create database $s owner \"$au\""
  gunzip -c $W/$d.sql.gz | docker exec -i kx-test-postgres-1 psql -U "$au" -v ON_ERROR_STOP=1 -q -d $s > $W/$d.restore.log 2>&1; rc=$?; t2=$(ts)
  [ $rc = 0 ] || grep ERROR $W/$d.restore.log | head -3
  echo "dump_time=$dumpt size=$(stat -c%s $W/$d.sql.gz) download_s=$(el $t0 $t1) load_s=$(el $t1 $t2) load_rc=$rc errors=$(grep -c ERROR $W/$d.restore.log)"
  U=$(docker exec $c printenv DATABASE_URL | sed -E "s#/${d}(\?|$)#/${s}\1#")
  case "$U" in *"/$s"*) ;; *) echo "URL rewrite failed, skipping migrate"; U="";; esac
  if [ -n "$U" ]; then
    if [ $d = passport ]; then
      t3=$(ts); docker exec -e DATABASE_URL="$U" $c tsx apps/dev-idp/src/migrate.ts > $W/$d.mig.log 2>&1; mrc=$?; t4=$(ts)
      [ $mrc = 0 ] || tail -6 $W/$d.mig.log | sed -E 's#[a-z]+://[^ ]*#<url>#g'
      echo "pending_before=n/a (idempotent migrate.ts, no ledger) migrate_rc=$mrc migrate_s=$(el $t3 $t4)"
    else
      docker exec -e DATABASE_URL="$U" $c npx prisma migrate status ${CFG[$d]} > $W/$d.st1.log 2>&1
      pend=$(docker exec kx-test-postgres-1 psql -U postgres -d $d -Atc "select migration_name from _prisma_migrations where finished_at is not null and rolled_back_at is null order by 1" > $W/$d.live.mig; docker exec kx-test-postgres-1 psql -U postgres -d $s -Atc "select migration_name from _prisma_migrations where finished_at is not null and rolled_back_at is null order by 1" > $W/$d.drill.mig; comm -23 $W/$d.live.mig $W/$d.drill.mig | wc -l)
      echo "applied_in_dump=$(wc -l < $W/$d.drill.mig) applied_live=$(wc -l < $W/$d.live.mig) pending_vs_live=$pend status_before: $(grep -iE 'up to date|have not yet been applied|following migration' $W/$d.st1.log | head -1)"
      t3=$(ts); docker exec -e DATABASE_URL="$U" $c npx prisma migrate deploy ${CFG[$d]} > $W/$d.mig.log 2>&1; mrc=$?; t4=$(ts)
      docker exec -e DATABASE_URL="$U" $c npx prisma migrate status ${CFG[$d]} > $W/$d.st2.log 2>&1
      [ $mrc = 0 ] || tail -6 $W/$d.mig.log | sed -E 's#[a-z]+://[^ ]*#<url>#g'
      echo "migrate_rc=$mrc migrate_s=$(el $t3 $t4) status_after: $(grep -iE 'up to date|have not yet been applied' $W/$d.st2.log | head -1)"
    fi
  fi
  echo "schema_live=$(schema $d) schema_drill=$(schema $s)"
  docker exec kx-test-postgres-1 psql -U postgres -d $d -Atc "$CNT" > $W/$d.live.cnt; docker exec kx-test-postgres-1 psql -U postgres -d $s -Atc "$CNT" > $W/$d.drill.cnt
  echo "tables_live=$(wc -l < $W/$d.live.cnt) tables_drill=$(wc -l < $W/$d.drill.cnt) rows_live=$(awk '{s+=$2}END{print s+0}' $W/$d.live.cnt) rows_drill=$(awk '{s+=$2}END{print s+0}' $W/$d.drill.cnt) tables_with_diff=$(diff $W/$d.live.cnt $W/$d.drill.cnt | grep -c '^<')"
  echo "diff_tables: $(join -a1 -e0 -o 0,1.2,2.2 $W/$d.live.cnt $W/$d.drill.cnt | awk '$2!=$3{printf "%s(live %s, dump %s) ", $1,$2,$3}' | head -c 900)"
  echo "rto_total_s=$(el $t0 $(ts)) data_age_at_restore=$(( $(date +%s) - $(date -d "$dumpt" +%s) ))s"
  $PG -c "drop database $s"
done
docker exec kx-test-postgres-1 psql -U postgres -Atc "select count(*) from pg_database where datname like 'drill_%'" | sed 's/^/scratch_dbs_left=/'
rm -rf $W /root/kx-drill.urls; echo DRILL_DONE
