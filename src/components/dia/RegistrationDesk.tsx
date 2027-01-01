'use client';

import { useActionState, useState, useTransition } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  acceptRegistration,
  rejectRegistration,
  saveRegistrationForm,
  type RegistrationState,
} from '@/app/actions/club-registrations';
import { DAY_FIELD_CLASS, DAY_TEXTAREA_CLASS, DayEmpty, DayField, DayMessage } from '@/components/dia/fields';
import { ShareButton } from '@/components/dia/ShareButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { TeamOption } from '@/lib/club-events';
import { CLUB_PRACTICED_SPORT_LABELS } from '@/lib/club-practiced-sports';
import type { ClubRegistration, RegistrationForm } from '@/lib/club-registrations';

const IDLE: RegistrationState = { ok: false, message: '' };

export function RegistrationDesk({ form, registrations, teams, inviteCode, origin }: {
  form: RegistrationForm | null;
  registrations: ClubRegistration[];
  teams: TeamOption[];
  inviteCode: string | null;
  origin: string;
}) {
  const [editing, setEditing] = useState(!form);
  const waiting = registrations.filter((row) => row.status === 'new');
  const accepted = registrations.filter((row) => row.status === 'accepted');

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Inscripciones</h1>
        {form ? <Badge variant={form.open ? 'default' : 'outline'}>{form.open ? 'Abierta' : 'Cerrada'}</Badge> : null}
      </div>

      {form?.open ? (
        <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-primary/25 bg-card/60 p-4">
          <span className="rounded-lg bg-white p-2"><QRCodeSVG value={`${origin}/inscripcion/${form.token}`} size={104} /></span>
          <div className="min-w-40 flex-1 space-y-3">
            <p className="text-sm text-muted-foreground">Comparte el enlace o imprime el código para la oficina.</p>
            <ShareButton path={`/inscripcion/${form.token}`} text={`${form.title}:`} label="Compartir inscripción" className="h-11 w-full" />
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-primary/20 p-4">
        <button type="button" className="flex min-h-11 w-full items-center justify-between text-left font-medium" aria-expanded={editing} onClick={() => setEditing(!editing)}>
          Formulario
          <span className="text-sm text-primary">{editing ? 'Ocultar' : 'Editar'}</span>
        </button>
        {editing ? <FormEditor form={form} /> : null}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Por revisar ({waiting.length})</h2>
        {waiting.length === 0 ? <DayEmpty>No hay solicitudes pendientes.</DayEmpty> : null}
        {waiting.map((row) => <RegistrationCard key={row.id} row={row} teams={teams} />)}
      </section>

      {accepted.length ? (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Aceptadas ({accepted.length})</h2>
          <ul className="divide-y divide-primary/10 rounded-xl border border-primary/20">
            {accepted.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 p-3">
                <span className="min-w-0 truncate text-sm">{row.first_name} {row.last_name}</span>
                {inviteCode ? (
                  <ShareButton
                    path={`/join?code=${inviteCode}`}
                    text={`Plaza confirmada para ${row.first_name}. Entra en el portal de familias con el email ${row.contact_email} y el código ${inviteCode}:`}
                    label="Invitar al portal"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function FormEditor({ form }: { form: RegistrationForm | null }) {
  const [state, action, pending] = useActionState(saveRegistrationForm, IDLE);
  return (
    <form action={action} className="mt-3 space-y-4">
      <DayField label="Título"><input name="title" required maxLength={120} defaultValue={form?.title ?? 'Inscripción'} className={DAY_FIELD_CLASS} /></DayField>
      <DayField label="Presentación (opcional)"><textarea name="intro" rows={3} maxLength={2000} defaultValue={form?.intro ?? ''} className={DAY_TEXTAREA_CLASS} /></DayField>
      <DayField label="Cómo cobra el club (opcional)" hint="Es solo un texto. El club cobra y factura a las familias por su cuenta; SynqAI no interviene.">
        <textarea name="paymentInstructions" rows={3} maxLength={2000} defaultValue={form?.payment_instructions ?? ''} className={DAY_TEXTAREA_CLASS} />
      </DayField>
      <DayField label="Política de privacidad del club" hint="Obligatoria para abrir. El club es responsable de estos datos: usa el texto que te dé tu asesor.">
        <textarea name="privacyText" rows={6} maxLength={6000} defaultValue={form?.privacy_text ?? ''} className={DAY_TEXTAREA_CLASS} />
      </DayField>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
        <input type="checkbox" name="open" defaultChecked={form?.open} className="size-5 accent-[hsl(var(--primary))]" />
        Inscripción abierta
      </label>
      <DayMessage state={state} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? 'Guardando…' : 'Guardar'}</Button>
    </form>
  );
}

function RegistrationCard({ row, teams }: { row: ClubRegistration; teams: TeamOption[] }) {
  const [state, action, pending] = useActionState(acceptRegistration, IDLE);
  const [confirm, setConfirm] = useState(false);
  const [rejecting, startTransition] = useTransition();
  const options = [...teams].sort((a, b) => Number(b.sport === row.sport) - Number(a.sport === row.sport));
  const birth = row.birth_date.split('-').reverse().join('/');

  return (
    <article className="space-y-3 rounded-2xl border border-primary/20 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{row.first_name} {row.last_name}</h3>
          <p className="text-sm text-muted-foreground">Nacimiento: {birth}</p>
        </div>
        <Badge variant="outline">{CLUB_PRACTICED_SPORT_LABELS[row.sport] ?? row.sport}</Badge>
      </div>
      <div className="space-y-0.5 break-words text-sm text-muted-foreground">
        {row.is_minor ? <p>Tutor: {row.contact_first_name} {row.contact_last_name}</p> : null}
        <p><a className="underline" href={`mailto:${row.contact_email}`}>{row.contact_email}</a> · <a className="underline" href={`tel:${row.contact_phone.replace(/\s/g, '')}`}>{row.contact_phone}</a></p>
        {row.notes ? <p>{row.notes}</p> : null}
        <p>{row.image_consent ? 'Autoriza el uso de su imagen' : 'No autoriza el uso de su imagen'}</p>
      </div>
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="id" value={row.id} />
        <select name="teamId" aria-label="Equipo" className={`${DAY_FIELD_CLASS} min-w-40 flex-1`}>
          {options.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select>
        <Button type="submit" className="h-11" disabled={pending || teams.length === 0}>{pending ? 'Creando…' : 'Aceptar'}</Button>
        <Button
          type="button" variant={confirm ? 'destructive' : 'ghost'} className="h-11" disabled={rejecting}
          onClick={() => (confirm ? startTransition(async () => void (await rejectRegistration(row.id))) : setConfirm(true))}
        >
          {confirm ? 'Borrar solicitud' : 'Rechazar'}
        </Button>
      </form>
      <DayMessage state={state} />
    </article>
  );
}
