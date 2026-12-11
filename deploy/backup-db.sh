#!/usr/bin/env bash
# Security review M2: nightly encrypted backup of the hosted database's data.
#
# Dumps the rows of the public and auth schemas (the tables themselves come from
# supabase/migrations), compresses them and encrypts them with `age` to a public key. The private
# key stays off this server, so a stolen server can't read the backups. Keeps 14 days.
#
# Settings come from /etc/builderqueue/backup.env (mode 600):
#   BACKUP_DB_URL      Supabase "Session pooler" connection string, with the database password
#   BACKUP_AGE_RECIPIENT  age public key (age1...) of the key you keep on your own computer
#   BACKUP_DIR         optional, default /var/backups/builderqueue
#   BACKUP_HEARTBEAT_URL  optional check-in URL, pinged only after a good backup
set -euo pipefail
umask 077

: "${BACKUP_DB_URL:?BACKUP_DB_URL is not set}"
: "${BACKUP_AGE_RECIPIENT:?BACKUP_AGE_RECIPIENT is not set}"
dir="${BACKUP_DIR:-/var/backups/builderqueue}"
mkdir -p "$dir"

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
out="$dir/builderqueue-$stamp.sql.gz.age"
tmp="$out.partial"
trap 'rm -f "$tmp"' EXIT

pg_dump "$BACKUP_DB_URL" \
  --data-only --schema=public --schema=auth \
  --exclude-table=auth.schema_migrations \
  --no-owner --no-privileges \
  | gzip -9 \
  | age -r "$BACKUP_AGE_RECIPIENT" -o "$tmp"

# An empty or tiny file means the dump failed part way.
if [ "$(stat -c %s "$tmp")" -lt 1024 ]; then
  echo "backup too small, keeping the previous ones" >&2
  exit 1
fi
mv "$tmp" "$out"
trap - EXIT

find "$dir" -name 'builderqueue-*.sql.gz.age' -type f -mtime +14 -delete
echo "backup written: $out ($(stat -c %s "$out") bytes)"

if [ -n "${BACKUP_HEARTBEAT_URL:-}" ]; then
  curl -fsS -m 10 --retry 3 "$BACKUP_HEARTBEAT_URL" >/dev/null || echo "heartbeat ping failed" >&2
fi
