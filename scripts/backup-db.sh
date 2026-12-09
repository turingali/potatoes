#!/usr/bin/env bash
# Back up the Railway Postgres to this laptop.
#
#   scripts/backup-db.sh             # writes ~/potatoes-backups/potatoes-YYYY-MM-DD-HHMM.sql.gz
#   BACKUP_DIR=/somewhere scripts/backup-db.sh
#
# Connects through Railway's private SSH tunnel (the database is never exposed publicly),
# saves a compressed plain-SQL dump, checks it, and keeps the newest $KEEP backups.
# Railway's Postgres adds per-column `SET (pg_attver=…)` options that stock Postgres rejects;
# they're stripped so a backup restores into any Postgres 18.
# Needs: railway CLI logged in and linked to this project, an SSH key registered with
# `railway ssh keys add`, and pg_dump of the same major version as the server (18).
#
# Restore into an EMPTY database:
#   gunzip -c ~/potatoes-backups/<file>.sql.gz | psql -v ON_ERROR_STOP=1 -d <database-url>
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-$HOME/potatoes-backups}"
KEEP="${KEEP:-30}"
PORT="${PORT:-55499}"

cd "$(dirname "$0")/.."
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

tunnel_pid=""
cleanup() { [ -n "$tunnel_pid" ] && kill "$tunnel_pid" 2>/dev/null || true; }
trap cleanup EXIT

# Credentials come from Railway at run time; nothing is stored on disk.
eval "$(railway variable list --service Postgres --json | python3 -c '
import sys, json, shlex
d = json.load(sys.stdin)
print("export PGUSER=%s PGPASSWORD=%s PGDATABASE=%s" % tuple(shlex.quote(d[k]) for k in ("PGUSER", "PGPASSWORD", "PGDATABASE")))
')"
export PGHOST=127.0.0.1 PGPORT="$PORT" PGSSLMODE=disable PGCONNECT_TIMEOUT=10

# Railway's SSH gateway occasionally answers "try again shortly", so retry the tunnel.
for attempt in 1 2 3 4 5; do
  railway connect Postgres --tunnel-only -P "$PORT" >/dev/null 2>&1 &
  tunnel_pid=$!
  for _ in $(seq 1 30); do
    if psql -Atqc 'select 1' >/dev/null 2>&1; then break 2; fi
    sleep 1
  done
  cleanup; tunnel_pid=""
  echo "tunnel not ready (attempt $attempt), retrying…" >&2
  sleep $((attempt * 3))
done
[ -n "$tunnel_pid" ] || { echo "couldn't open the Railway tunnel" >&2; exit 1; }

file="$BACKUP_DIR/potatoes-$(date +%Y-%m-%d-%H%M).sql.gz"
pg_dump --format=plain --no-owner --no-privileges | grep -v 'SET (pg_attver=' | gzip -9 > "$file.partial"
# pg_dump ends every complete dump with this line.
gunzip -c "$file.partial" | tail -n 5 | grep -q 'PostgreSQL database dump complete' \
  || { echo "backup looks incomplete, keeping the previous ones" >&2; rm -f "$file.partial"; exit 1; }
mv "$file.partial" "$file"
chmod 600 "$file"

meals=$(psql -Atqc 'select count(*) from meals')
echo "backed up $(du -h "$file" | cut -f1) to $file ($meals meals)"

# Keep the newest $KEEP backups.
ls -1t "$BACKUP_DIR"/potatoes-*.sql.gz 2>/dev/null | tail -n +"$((KEEP + 1))" | xargs -r rm --
