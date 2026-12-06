#!/usr/bin/env bash
# Builds a fresh database from the migrations and the seed on a plain
# PostgreSQL server. Usage: tests/db/reset.sh [database-name]
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${PGHOST:=127.0.0.1}" "${PGPORT:=5432}" "${PGUSER:=postgres}" "${PGPASSWORD:=postgres}"
export PGHOST PGPORT PGUSER PGPASSWORD
DB="${1:-pvf_test}"
psql -q -d postgres -v ON_ERROR_STOP=1 -c "drop database if exists \"$DB\" with (force)" -c "create database \"$DB\""
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f tests/db/supabase-stub.sql
for f in supabase/migrations/*.sql; do
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f "$f" || { echo "FAILED: $f" >&2; exit 1; }
done
if [ "${SEED:-0}" = "1" ]; then
  psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/seed.sql
fi
echo "database $DB is ready"
