#!/bin/bash
# Private throwaway Postgres for qualification only: container kx-qual-pg on 127.0.0.1:55777. usage: pg.sh up|down
case "$1" in
  up) docker rm -f kx-qual-pg >/dev/null 2>&1; docker run -d --name kx-qual-pg -p 127.0.0.1:55777:5432 --cpus 4 --memory 4g -e POSTGRES_PASSWORD=qual postgres:17 -c max_connections=200 >/dev/null
      until docker exec kx-qual-pg pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do sleep 1; done ;;
  down) docker rm -f kx-qual-pg >/dev/null 2>&1 ;;
esac
