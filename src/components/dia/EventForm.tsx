'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveEvent, type DayState } from '@/app/actions/club-events';
import { DAY_FIELD_CLASS, DAY_TEXTAREA_CLASS, DayField, DayMessage } from '@/components/dia/fields';
import { Button } from '@/components/ui/button';
import { EVENT_KIND_LABELS, type ClubEvent, type EventKind, type TeamOption } from '@/lib/club-events';
import { clubDate, clubHour } from '@/lib/club-time';
import { cn } from '@/lib/utils';

const IDLE: DayState = { ok: false, message: '' };

export function EventForm({ teams, timeZone, event, defaultTeamId, onSaved }: {
  teams: TeamOption[];
  timeZone: string;
  event?: ClubEvent;
  defaultTeamId?: string;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveEvent, IDLE);
  const [kind, setKind] = useState<EventKind>(event?.kind ?? 'match');

  useEffect(() => {
    if (!state.ok || !state.id) return;
    if (event) {
      router.refresh();
      onSaved?.();
    } else {
      router.push(`/portal/agenda/${state.id}`);
    }
  }, [state, event, onSaved, router]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={event?.id ?? ''} />
      <input type="hidden" name="kind" value={kind} />
      {event ? null : (
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo">
          {(['match', 'training', 'other'] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={kind === value}
              onClick={() => setKind(value)}
              className={cn(
                'h-11 rounded-md border text-sm font-medium',
                kind === value ? 'border-primary bg-primary/15 text-primary' : 'border-primary/20 text-muted-foreground'
              )}
            >
              {EVENT_KIND_LABELS[value]}
            </button>
          ))}
        </div>
      )}

      <DayField label="Equipo">
        <select name="teamId" required defaultValue={event?.team_id ?? defaultTeamId ?? teams[0]?.id} className={DAY_FIELD_CLASS}>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>{team.name}</option>
          ))}
        </select>
      </DayField>

      {kind === 'match' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <DayField label="Rival">
            <input name="opponent" required maxLength={80} defaultValue={event?.opponent ?? ''} className={DAY_FIELD_CLASS} />
          </DayField>
          <DayField label="Jugamos">
            <select name="venue" defaultValue={event && !event.is_home ? 'away' : 'home'} className={DAY_FIELD_CLASS}>
              <option value="home">En casa</option>
              <option value="away">Fuera</option>
            </select>
          </DayField>
        </div>
      ) : null}
      {kind === 'other' ? (
        <DayField label="Título">
          <input name="title" required maxLength={120} defaultValue={event?.title ?? ''} className={DAY_FIELD_CLASS} />
        </DayField>
      ) : null}

      <DayField label="Fecha">
        <input
          type="date" name="date" required
          defaultValue={clubDate(event?.starts_at ?? new Date(), timeZone)}
          className={DAY_FIELD_CLASS}
        />
      </DayField>
      <div className="grid grid-cols-2 gap-3">
        <DayField label="Empieza">
          <input type="time" name="start" required defaultValue={event ? clubHour(event.starts_at, timeZone) : '18:00'} className={DAY_FIELD_CLASS} />
        </DayField>
        <DayField label="Termina">
          <input type="time" name="end" required defaultValue={event ? clubHour(event.ends_at, timeZone) : '19:30'} className={DAY_FIELD_CLASS} />
        </DayField>
      </div>
      {kind === 'match' ? (
        <DayField label="Hora de llegada (opcional)">
          <input type="time" name="meet" defaultValue={event?.meet_at ? clubHour(event.meet_at, timeZone) : ''} className={DAY_FIELD_CLASS} />
        </DayField>
      ) : null}
      <DayField label="Lugar (opcional)">
        <input name="location" maxLength={160} defaultValue={event?.location ?? ''} className={DAY_FIELD_CLASS} />
      </DayField>
      <DayField label="Nota para las familias (opcional)">
        <textarea name="notes" rows={3} maxLength={1000} defaultValue={event?.notes ?? ''} className={DAY_TEXTAREA_CLASS} />
      </DayField>

      <DayMessage state={state} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>
        {pending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  );
}
