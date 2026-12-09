#!/bin/bash
# RPO/RTO under loss of the primary data directory: base backup + continuous WAL archive, heartbeat writes, SIGKILL,
# restore from backup + archive ONLY. Measures how much committed data is lost for a given archive_timeout.
# usage: pitr-drill.sh <archive_timeout seconds> <write seconds>
T=${1:-10}; SECS=${2:-45}; C=kx-qual-pitr; V=kx-qual-pitr-arch
docker rm -f $C ${C}r >/dev/null 2>&1; docker volume rm $V >/dev/null 2>&1; docker volume create $V >/dev/null
docker run --rm -v $V:/arch postgres:17 bash -c 'mkdir -p /arch/wal /arch/base && chown -R postgres:postgres /arch' >/dev/null
docker run -d --name $C -v $V:/arch -e POSTGRES_PASSWORD=qual postgres:17 -c wal_level=replica -c archive_mode=on -c archive_timeout=$T -c "archive_command=test ! -f /arch/wal/%f && cp %p /arch/wal/%f" >/dev/null
until docker exec $C pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 1; done
P() { docker exec -i $C psql -U postgres -At -c "$1"; }
P "create table hb(id bigserial primary key, at timestamptz not null default clock_timestamp())" >/dev/null
docker exec -u postgres $C pg_basebackup -D /arch/base/b1 -X none -c fast
docker exec -d $C bash -c 'while :; do psql -U postgres -qc "insert into hb default values" >/dev/null 2>&1; sleep 0.2; done'
sleep $SECS
last=$(P "select max(id)||'|'||extract(epoch from max(at)) from hb")
docker kill -s KILL $C >/dev/null; docker rm $C >/dev/null     # primary and its data directory are gone
start=$(perl -MTime::HiRes=time -e 'printf "%d\n", time()*1000')
docker run -d --name ${C}r -v $V:/arch --entrypoint bash postgres:17 -c 'set -e; D=/var/lib/postgresql/restore; mkdir -p $D; cp -a /arch/base/b1/. $D/; chown -R postgres:postgres $D; chmod 700 $D; touch $D/recovery.signal; echo "restore_command = '"'"'cp /arch/wal/%f %p'"'"'" >> $D/postgresql.auto.conf; chown postgres $D/recovery.signal; exec gosu postgres postgres -D $D -c archive_mode=off' >/dev/null
for i in $(seq 1 120); do r=$(docker exec ${C}r psql -U postgres -At -c "select not pg_is_in_recovery()" 2>/dev/null); [ "$r" = t ] && break; sleep 0.5; done
rto=$(( $(perl -MTime::HiRes=time -e 'printf "%d\n", time()*1000') - start ))
got=$(docker exec ${C}r psql -U postgres -At -c "select coalesce(max(id),0)||'|'||coalesce(extract(epoch from max(at)),0) from hb")
lostRows=$(( ${last%%|*} - ${got%%|*} )); rpo=$(perl -e "printf '%.1f', ${last##*|} - ${got##*|}")
echo "{\"archiveTimeoutS\":$T,\"writeSeconds\":$SECS,\"lastCommittedRow\":${last%%|*},\"lastRecoveredRow\":${got%%|*},\"lostRows\":$lostRows,\"rpoSeconds\":$rpo,\"rtoMs\":$rto,\"recovered\":$([ "$r" = t ] && echo true || echo false)}"
docker rm -f ${C}r >/dev/null; docker volume rm $V >/dev/null
