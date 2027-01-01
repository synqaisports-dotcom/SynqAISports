#!/usr/bin/env bash
# Aplica en orden las migraciones que falten y apunta cuáles están puestas.
#
#   SYNQ_DB_URL=postgresql://... scripts/apply-migrations.sh
#   SYNQ_DB_URL=postgresql://... scripts/apply-migrations.sh --desde 20270101100000
#
# --desde: para una base que ya tenía el esquema antes de usar este script. Da por puestas
# las migraciones anteriores a esa fecha y aplica el resto.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${SYNQ_DB_URL:?Falta SYNQ_DB_URL}"
from=""
if [ "${1:-}" = "--desde" ]; then from="${2:?Falta la fecha}"; fi

export PGOPTIONS='--client-min-messages=warning'
db() { psql "$SYNQ_DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

# El esquema synq_ops no lo publica la API de Supabase.
db -c "create schema if not exists synq_ops" \
   -c "create table if not exists synq_ops.migrations (name text primary key, applied_at timestamptz not null default now())"

known=$(db -Atc "select count(*) from synq_ops.migrations")
existing=$(db -Atc "select to_regclass('public.synq_clubs') is not null")
if [ "$known" = 0 ] && [ "$existing" = t ] && [ -z "$from" ]; then
  echo "La base ya tiene tablas de SynqAI y no consta qué migraciones lleva. Usa --desde." >&2
  exit 1
fi

for file in supabase/migrations/*.sql; do
  name=$(basename "$file")
  [ "$(db -Atc "select count(*) from synq_ops.migrations where name = '$name'")" = 0 ] || continue
  if [ "$known" = 0 ] && [ -n "$from" ] && [[ "$name" < "$from" ]]; then
    db -c "insert into synq_ops.migrations (name) values ('$name')"
    echo "ya estaba  $name"
    continue
  fi
  db --single-transaction -f "$file" -c "insert into synq_ops.migrations (name) values ('$name')" > /dev/null
  echo "aplicada   $name"
done
db -c "notify pgrst, 'reload schema'"
echo "Base de datos al día"
