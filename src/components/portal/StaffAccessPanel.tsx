'use client';

import { useActionState } from 'react';
import {
  inviteStaffPerson,
  revokeStaffPerson,
  type StaffAccessRow,
  type StaffAccessState,
} from '@/app/actions/staff-access';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const ROLE_OPTIONS = [
  ['coach', 'Entrenador: solo sus equipos'],
  ['delegate', 'Delegado: solo sus equipos'],
  ['coordinator', 'Coordinador de etapa'],
  ['sport_director', 'Director deportivo'],
  ['methodology', 'Metodología'],
  ['treasurer', 'Tesorero'],
  ['physio', 'Fisioterapeuta'],
  ['president', 'Presidencia'],
  ['admin', 'Administración: todo'],
] as const;

const ROLE_LABEL: Record<string, string> = Object.fromEntries(
  ROLE_OPTIONS.map(([value, label]) => [value, label.split(':')[0]])
);
const IDLE: StaffAccessState = { ok: true, message: '' };

function AccessRow({ row }: { row: StaffAccessRow }) {
  const [invite, inviteAction, inviting] = useActionState(inviteStaffPerson, IDLE);
  const [revoke, revokeAction, revoking] = useActionState(revokeStaffPerson, IDLE);
  const feedback = revoke.message ? revoke : invite;
  const suggested = ROLE_OPTIONS.some(([value]) => value === row.access_profile) ? row.access_profile! : 'coach';

  return (
    <li className="rounded-xl border border-primary/15 bg-muted/5 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{row.full_name}</p>
          <p className="truncate text-xs text-muted-foreground">{row.email ?? 'Sin email en su ficha'}</p>
        </div>
        <Badge variant={row.role ? 'default' : 'outline'}>{row.role ? ROLE_LABEL[row.role] : 'Sin acceso'}</Badge>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <form action={inviteAction} className="flex min-w-0 flex-1 flex-wrap gap-2">
          <input type="hidden" name="personId" value={row.person_id} />
          <select
            name="role"
            aria-label={`Perfil de ${row.full_name}`}
            defaultValue={row.role ?? suggested}
            className="h-11 min-w-0 flex-1 rounded-md border border-primary/25 bg-background px-3 text-sm text-foreground"
          >
            {ROLE_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Button type="submit" className="h-11" disabled={inviting || !row.email}>
            {row.role ? 'Cambiar' : 'Dar acceso'}
          </Button>
        </form>
        {row.role ? (
          <form action={revokeAction}>
            <input type="hidden" name="personId" value={row.person_id} />
            <Button type="submit" variant="outline" className="h-11" disabled={revoking}>
              Retirar
            </Button>
          </form>
        ) : null}
      </div>
      {feedback.message ? (
        <p role="status" className={`mt-2 text-xs ${feedback.ok ? 'text-primary' : 'text-destructive'}`}>
          {feedback.message}
        </p>
      ) : null}
    </li>
  );
}

export function StaffAccessPanel({ rows }: { rows: StaffAccessRow[] }) {
  return (
    <section className="mt-10 max-w-2xl">
      <h2 className="text-lg font-semibold text-foreground">Accesos al portal</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Cada persona recibe un correo para crear su contraseña. Entrenadores y delegados solo ven los equipos
        que tienen asignados en su ficha.
      </p>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">
          Añade primero a las personas en Staff o Estructura, con su email.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <AccessRow key={row.person_id} row={row} />
          ))}
        </ul>
      )}
    </section>
  );
}
