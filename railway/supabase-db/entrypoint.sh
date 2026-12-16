#!/bin/sh
# Railway volume prep for the Supabase Postgres image.
#
# A Railway volume is an ext4 filesystem: its root always contains lost+found,
# so the volume must mount at /var/lib/postgresql (one level above PGDATA) —
# initdb refuses to initialize directly into a mount point. The mount arrives
# root-owned; the stock docker-entrypoint.sh only fixes ownership on paths it
# creates itself, so we normalize it here before handing off.
#
# The wipe is guarded by PG_VERSION: a leftover data/ without it is debris from
# a failed init, never a real cluster, so removing it is safe. A directory that
# does have PG_VERSION is a live database and is never touched.
set -e

PARENT=/var/lib/postgresql
DATA=$PARENT/data

if [ ! -f "$DATA/PG_VERSION" ]; then
  rm -rf "$DATA" "$PARENT/pgdata"
fi

mkdir -p "$DATA"
chown -R postgres:postgres "$PARENT"

exec docker-entrypoint.sh "$@"
