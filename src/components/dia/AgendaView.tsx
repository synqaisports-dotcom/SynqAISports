'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarPlus, ChevronRight, MapPin, Repeat } from 'lucide-react';
import { generateTrainings, type DayState } from '@/app/actions/club-events';
import { EventForm } from '@/components/dia/EventForm';
import { DAY_FIELD_CLASS, DayEmpty, DayField, DayMessage } from '@/components/dia/fields';
import { PortalSheetBody, PortalSheetContent, PortalSheetHeader } from '@/components/portal/PortalSheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetTitle } from '@/components/ui/sheet';
import { eventResult, eventTitle, type ClubEvent, type TeamOption } from '@/lib/club-events';
import { clubDayLabel, clubHour } from '@/lib/club-time';
import { cn } from '@/lib/utils';

const IDLE: DayState = { ok: false, message: '' };

function EventStateBadge({ event }: { event: ClubEvent }) {
  if (event.status === 'cancelled') return <Badge variant="destructive">Cancelado</Badge>;
  if (event.status === 'live') return <Badge>En juego</Badge>;
  if (event.kind === 'match' && event.status === 'scheduled') {
    return <Badge variant="outline">{event.callup_published_at ? 'Convocado' : 'Sin convocar'}</Badge>;
  }
  return null;
}

function EventRow({ event, timeZone }: { event: ClubEvent; timeZone: string }) {
  const result = eventResult(event);
  return (
    <Link
      href={`/portal/agenda/${event.id}`}
      className="flex items-center gap-3 rounded-xl border border-primary/20 bg-card/60 p-3 transition-colors hover:border-primary/45"
    >
      <span className="w-12 shrink-0 text-center text-sm font-semibold tabular-nums text-primary">
        {clubHour(event.starts_at, timeZone)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm font-medium text-foreground', event.status === 'cancelled' && 'line-through opacity-60')}>
          {eventTitle(event)}
        </span>
        {event.location ? (
          <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3 shrink-0" />
            <span className="truncate">{event.location}</span>
          </span>
        ) : null}
      </span>
      {result ? <span className="shrink-0 text-base font-bold tabular-nums">{result}</span> : null}
      <EventStateBadge event={event} />
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

function TrainingGenerator({ teams, defaultTeamId }: { teams: TeamOption[]; defaultTeamId?: string }) {
  const [state, action, pending] = useActionState(generateTrainings, IDLE);
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Usa los días y horas de entreno de cada equipo. Si repites, no se duplican.
      </p>
      <DayField label="Equipo">
        <select name="teamId" defaultValue={defaultTeamId ?? teams[0]?.id} className={DAY_FIELD_CLASS}>
          {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
        </select>
      </DayField>
      <DayField label="Semanas">
        <select name="weeks" defaultValue="4" className={DAY_FIELD_CLASS}>
          {[2, 4, 8, 12, 20].map((weeks) => <option key={weeks} value={weeks}>{weeks} semanas</option>)}
        </select>
      </DayField>
      <DayMessage state={state} />
      <Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? 'Creando…' : 'Crear entrenos'}</Button>
    </form>
  );
}

export function AgendaView({ events, teams, timeZone, teamId, past }: {
  events: ClubEvent[];
  teams: TeamOption[];
  timeZone: string;
  teamId: string | null;
  past: boolean;
}) {
  const router = useRouter();
  const [panel, setPanel] = useState<'event' | 'trainings' | null>(null);
  const canManage = teams.length > 0;

  const days: { label: string; events: ClubEvent[] }[] = [];
  for (const event of events) {
    const label = clubDayLabel(event.starts_at, timeZone);
    if (days.at(-1)?.label === label) days.at(-1)!.events.push(event);
    else days.push({ label, events: [event] });
  }

  function go(next: { team?: string | null; past?: boolean }) {
    const query = new URLSearchParams();
    const team = next.team === undefined ? teamId : next.team;
    if (team) query.set('equipo', team);
    if (next.past ?? past) query.set('ver', 'pasado');
    router.push(`/portal/agenda${query.size ? `?${query}` : ''}`);
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Agenda</h1>
        {canManage ? (
          <div className="flex gap-2">
            <Button variant="outline" className="h-11" onClick={() => setPanel('trainings')}><Repeat />Entrenos</Button>
            <Button className="h-11" onClick={() => setPanel('event')}><CalendarPlus />Nuevo</Button>
          </div>
        ) : null}
      </div>

      <div className="flex gap-2">
        {teams.length > 1 ? (
          <select aria-label="Equipo" value={teamId ?? ''} onChange={(e) => go({ team: e.target.value || null })} className={DAY_FIELD_CLASS}>
            <option value="">Todos los equipos</option>
            {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
        ) : null}
        <Button variant="outline" className="h-11 shrink-0" onClick={() => go({ past: !past })}>
          {past ? 'Ver próximos' : 'Ver pasados'}
        </Button>
      </div>

      {days.length === 0 ? (
        <DayEmpty>
          {past ? 'No hay nada en los últimos 60 días.' : 'No hay nada previsto.'}
          {!past && canManage ? ' Crea un partido o genera los entrenos del mes.' : ''}
        </DayEmpty>
      ) : (
        days.map((day) => (
          <section key={day.label} className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">{day.label}</h2>
            {day.events.map((event) => <EventRow key={event.id} event={event} timeZone={timeZone} />)}
          </section>
        ))
      )}

      <Sheet open={panel !== null} onOpenChange={(open) => !open && setPanel(null)}>
        <PortalSheetContent aria-describedby={undefined}>
          <PortalSheetHeader>
            <SheetTitle>{panel === 'trainings' ? 'Crear entrenos' : 'Nuevo en la agenda'}</SheetTitle>
          </PortalSheetHeader>
          <PortalSheetBody>
            {panel === 'trainings' ? <TrainingGenerator teams={teams} defaultTeamId={teamId ?? undefined} /> : null}
            {panel === 'event' ? <EventForm teams={teams} timeZone={timeZone} defaultTeamId={teamId ?? undefined} /> : null}
          </PortalSheetBody>
        </PortalSheetContent>
      </Sheet>
    </div>
  );
}
