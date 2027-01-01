# SynqAI — Supabase

SynqAI usa un **proyecto Supabase independiente** de TrendPulse (tablas `synq_*`).

**Guía completa desde cero:** `docs/SUPABASE_VERCEL_DESDE_CERO.md`

## Entornos recomendados

| Proyecto Supabase | Uso |
|-------------------|-----|
| `synqai-staging` | Desarrollo, QA, Preview Vercel |
| `synqai-prod` | Producción en `www.synqai.net` |

Mismas migraciones en ambos; solo cambian las variables por entorno.

## Setup rápido

```bash
# 1. Crear proyecto en supabase.com/dashboard
# 2. Generar SQL único
npm run supabase:bundle
# 3. Pegar supabase/.bundle/full_schema.sql en SQL Editor → Run
# 4. (Opcional demo) Ejecutar supabase/seed/001_demo_club.sql
# 5. Copiar URL + keys a Vercel / .env.local
```

## Variables

| Variable | Obligatoria | Notas |
|----------|-------------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sí | Alias: `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `SUPABASE_SERVICE_ROLE_KEY` | Demo con persistencia | Alias: `SUPABASE_SECRET_KEY`. Solo servidor |
| `SYNQ_VERCEL_DEMO` | Demo en Vercel | `true` = portal sin login |
| `NEXT_PUBLIC_SYNQ_DEMO_MODE` | Demo local | Mismo efecto que arriba |
| `SYNQ_DEMO_CLUB_ID` | No | UUID club en `synq_clubs` |

## Migraciones

`scripts/apply-migrations.sh` aplica en orden las que falten y apunta las que ya están. Necesita `SYNQ_DB_URL`.

## Storage

- Bucket `club-media` (público) — migración `20260703000000_club_media_storage.sql`

## Primer usuario (login real)

Ver `docs/SUPABASE_VERCEL_DESDE_CERO.md` §6.
