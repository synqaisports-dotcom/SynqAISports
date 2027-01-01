#!/usr/bin/env bash
# Aplica todas las migraciones en una base vacía y ejecuta las pruebas de permisos.
# Uso: supabase/tests/run.sh   (requiere un Postgres local; usa PGHOST, PGUSER… si existen)
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${SYNQ_TEST_DB:-synq_test}"
psql -q -d postgres -c "drop database if exists $DB" -c "create database $DB"
run() { PGOPTIONS='--client-min-messages=warning' psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }
run supabase/tests/00_supabase_shim.sql
for file in supabase/migrations/*.sql; do run "$file"; done
for file in supabase/tests/*_test.sql; do run "$file"; done
echo "Permisos: todas las pruebas correctas"
