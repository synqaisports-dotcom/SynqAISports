'use client';

import { useOptimistic, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Clock, MapPin, Pencil, Radio, Trash2 } from 'lucide-react';
import {
  deleteEvent,
  publishCallup,
  saveResult,
  setAttendance,
  setCalled,
  setEventStatus,
  setLivePublic,
  type DayState,
} from '@/app/actions/club-events';
import { EventForm } from '@/components/dia/EventForm';
import { DayEmpty, DayMessage } from '@/components/dia/fields';
import { ShareButton } from '@/components/dia/ShareButton';
import { PortalSheetBody, PortalSheetContent, PortalSheetHeader } from '@/components/portal/PortalSheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetTitle } from '@/components/ui/sheet';
import {
  ATTENDANCE_LABELS,
  eventResult,
  eventSides,
  eventTitle,
  type ClubEvent,
  type EventAttendance,
  type RosterPlayer,
  type TeamOption,
} from '@/lib/club-events';
import { clubDayLabel, clubHour } from '@/lib/club-time';
import { cn } from '@/lib/utils';

type Tab = 'callup' | 'attendance';
type Patch = { ids: string[]; patch: Partial<RosterPlayer> };

const ATTENDANCE_ORDER: EventAttendance[] = ['present', 'late', 'excused', 'absent'];

function ResponseText({ player, asked }: { player: RosterPlayer; asked: boolean }) {
  if (!asked) return null;
  if (!player.response) return <span className="text-xs text-muted-foreground">Sin respuesta</span>;
  return (
    <span className={cn('text-xs', player.response === 'yes' ? 'text-emerald-400' : 'text-amber-400')}>
      {player.response === 'yes' ? 'Va' : 'No va'}
      {player.response_note ? `: ${player.response_note}` : ''}
    </span>
  );
}

export function EventDetailView({ event, roster, canManage, teams, timeZone }: {
  event: ClubEvent;
  roster: RosterPlayer[];
  canManage: boolean;
  teams: TeamOption[];
  timeZone: string;
}) {
  const router = useRouter();
  const isMatch = event.kind === 'match';
  const started = Date.parse(event.starts_at) <= Date.now() + 30 * 60_000;
  const [tab, setTab] = useState<Tab>(isMatch && !started ? 'callup' : 'attendance');
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState<DayState>({ ok: true, message: '' });
  const [pending, startTransition] = useTransition();
  const [players, patchPlayers] = useOptimistic(roster, (current, { ids, patch }: Patch) =>
    current.map((player) => (ids.includes(player.player_id) ? { ...player, ...patch } : player))
  );

  function run(action: () => Promise<DayState>, optimistic?: Patch) {
    startTransition(async () => {
      if (optimistic) patchPlayers(optimistic);
      const result = await action();
      setMessage(result);
      router.refresh();
    });
  }

  const called = players.filter((player) => player.called);
  const list = tab === 'attendance' && isMatch && called.length ? called : players;
  const going = called.filter((player) => player.response === 'yes').length;
  const declined = called.filter((player) => player.response === 'no').length;
  const attended = list.filter((player) => player.attendance === 'present' || player.attendance === 'late').length;
  const result = eventResult(event);
  const when = `${clubDayLabel(event.starts_at, timeZone)}, ${clubHour(event.starts_at, timeZone)}`;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <Link href="/portal/agenda" className="inline-flex h-11 items-center gap-2 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="size-4" />Agenda
      </Link>

      <header className="space-y-3 rounded-2xl border border-primary/25 bg-card/60 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold leading-tight">{eventTitle(event)}</h1>
            {isMatch ? <p className="text-sm text-muted-foreground">{event.team_name}</p> : null}
          </div>
          {result ? <p className="shrink-0 text-2xl font-bold tabular-nums">{result}</p> : null}
        </div>
        <div className="space-y-1 text-sm text-muted-foreground">
          <p className="flex items-center gap-2">
            <Clock className="size-4 shrink-0" />
            {when} a {clubHour(event.ends_at, timeZone)}
            {event.meet_at ? ` · Llegada ${clubHour(event.meet_at, timeZone)}` : ''}
          </p>
          {event.location ? <p className="flex items-center gap-2"><MapPin className="size-4 shrink-0" />{event.location}</p> : null}
        </div>
        {event.notes ? <p className="whitespace-pre-line text-sm">{event.notes}</p> : null}
        {event.status === 'cancelled' ? <Badge variant="destructive">Cancelado</Badge> : null}

        {canManage ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {isMatch && event.status !== 'cancelled' ? (
              <Button asChild className="h-11">
                <Link href={`/portal/agenda/${event.id}/marcador`}><Radio />Marcador</Link>
              </Button>
            ) : null}
            <Button variant="outline" className="h-11" onClick={() => setEditing(true)}><Pencil />Editar</Button>
            <Button
              variant="outline" className="h-11" disabled={pending}
              onClick={() => run(() => setEventStatus(event.id, event.status === 'cancelled' ? 'scheduled' : 'cancelled'))}
              hidden={event.status === 'live' || event.status === 'finished'}
            >
              {event.status === 'cancelled' ? 'Recuperar' : 'Cancelar evento'}
            </Button>
          </div>
        ) : null}
        <DayMessage state={message} />
      </header>

      {canManage && isMatch ? <LiveAndResult event={event} pending={pending} run={run} /> : null}

      {!canManage ? (
        <DayEmpty>Solo el cuerpo técnico del equipo ve la convocatoria y la asistencia.</DayEmpty>
      ) : (
        <section className="space-y-3">
          {isMatch ? (
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-primary/20 p-1" role="tablist">
              {(['callup', 'attendance'] as const).map((value) => (
                <button
                  key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}
                  className={cn('h-11 rounded-lg text-sm font-medium', tab === value ? 'bg-primary/15 text-primary' : 'text-muted-foreground')}
                >
                  {value === 'callup' ? 'Convocatoria' : 'Asistencia'}
                </button>
              ))}
            </div>
          ) : (
            <h2 className="text-lg font-semibold">Asistencia</h2>
          )}

          {players.length === 0 ? (
            <DayEmpty>
              Este equipo no tiene jugadores. Añádelos en{' '}
              <Link href="/portal/cantera/jugadores" className="text-primary underline">Jugadores</Link>.
            </DayEmpty>
          ) : tab === 'callup' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {called.length} convocados
                  {event.callup_published_at ? ` · ${going} van · ${declined} no · ${called.length - going - declined} sin responder` : ''}
                </p>
                <Button
                  variant="ghost" className="h-11" disabled={pending}
                  onClick={() => {
                    const ids = players.map((player) => player.player_id);
                    const next = called.length < players.length;
                    run(() => setCalled(event.id, ids, next), { ids, patch: { called: next } });
                  }}
                >
                  {called.length < players.length ? 'Convocar a todos' : 'Quitar a todos'}
                </Button>
              </div>
              <ul className="divide-y divide-primary/10 rounded-xl border border-primary/20">
                {players.map((player) => (
                  <li key={player.player_id}>
                    <label className="flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2">
                      <input
                        type="checkbox" checked={player.called} className="size-5 shrink-0 accent-[hsl(var(--primary))]"
                        onChange={(e) => {
                          const next = e.target.checked;
                          const ids = [player.player_id];
                          run(() => setCalled(event.id, ids, next), { ids, patch: { called: next } });
                        }}
                      />
                      <span className="w-6 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{player.jersey_number ?? ''}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{player.name}</span>
                      <ResponseText player={player} asked={player.called && Boolean(event.callup_published_at)} />
                    </label>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                {event.callup_published_at ? (
                  <>
                    <ShareButton
                      path="/familias"
                      text={`Convocatoria ${eventTitle(event)}, ${when}. Confirma aquí:`}
                      label="Avisar a las familias"
                      className="h-11 flex-1"
                    />
                    <Button variant="ghost" className="h-11" disabled={pending} onClick={() => run(() => publishCallup(event.id, false))}>
                      Retirar
                    </Button>
                  </>
                ) : (
                  <Button className="h-11 flex-1" disabled={pending || called.length === 0} onClick={() => run(() => publishCallup(event.id, true))}>
                    Publicar convocatoria
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{attended} de {list.length}</p>
                <Button
                  variant="ghost" className="h-11" disabled={pending}
                  onClick={() => {
                    const ids = list.filter((player) => !player.attendance && player.response !== 'no').map((player) => player.player_id);
                    run(() => setAttendance(event.id, ids, 'present'), { ids, patch: { attendance: 'present' } });
                  }}
                >
                  Marcar al resto presente
                </Button>
              </div>
              <ul className="divide-y divide-primary/10 rounded-xl border border-primary/20">
                {list.map((player) => (
                  <li key={player.player_id} className="space-y-2 px-3 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium">{player.name}</span>
                      <ResponseText player={player} asked={player.response !== null} />
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {ATTENDANCE_ORDER.map((value) => {
                        const active = player.attendance === value;
                        return (
                          <button
                            key={value} type="button" aria-pressed={active}
                            onClick={() => {
                              const next = active ? null : value;
                              const ids = [player.player_id];
                              run(() => setAttendance(event.id, ids, next), { ids, patch: { attendance: next } });
                            }}
                            className={cn(
                              'h-11 rounded-md border text-xs font-medium',
                              !active && 'border-primary/15 text-muted-foreground',
                              active && (value === 'present' || value === 'late') && 'border-emerald-400/60 bg-emerald-500/15 text-emerald-300',
                              active && (value === 'excused' || value === 'absent') && 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                            )}
                          >
                            {ATTENDANCE_LABELS[value]}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {canManage ? (
        <div className="flex justify-end">
          <Button
            variant={confirmDelete ? 'destructive' : 'ghost'} className="h-11" disabled={pending}
            onClick={() => {
              if (!confirmDelete) return setConfirmDelete(true);
              startTransition(async () => {
                const deleted = await deleteEvent(event.id);
                if (deleted.ok) router.push('/portal/agenda');
                else setMessage(deleted);
              });
            }}
          >
            <Trash2 />{confirmDelete ? 'Pulsa otra vez para borrar' : 'Borrar'}
          </Button>
        </div>
      ) : null}

      <Sheet open={editing} onOpenChange={setEditing}>
        <PortalSheetContent aria-describedby={undefined}>
          <PortalSheetHeader><SheetTitle>Editar</SheetTitle></PortalSheetHeader>
          <PortalSheetBody>
            {editing ? <EventForm teams={teams} timeZone={timeZone} event={event} onSaved={() => setEditing(false)} /> : null}
          </PortalSheetBody>
        </PortalSheetContent>
      </Sheet>
    </div>
  );
}

function LiveAndResult({ event, pending, run }: {
  event: ClubEvent;
  pending: boolean;
  run: (action: () => Promise<DayState>) => void;
}) {
  const [home, away] = eventSides(event);
  const canSetResult = event.status !== 'live' && event.status !== 'cancelled' && Date.parse(event.starts_at) <= Date.now();

  return (
    <section className="space-y-4 rounded-2xl border border-primary/20 p-4">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
        <span>
          <span className="block text-sm font-medium">Marcador público</span>
          <span className="block text-xs text-muted-foreground">Cualquiera con el enlace ve los equipos y el resultado. Nunca nombres.</span>
        </span>
        <input
          type="checkbox" role="switch" checked={event.live_public} disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            run(() => setLivePublic(event.id, next));
          }}
          className="size-6 shrink-0 accent-[hsl(var(--primary))]"
        />
      </label>
      {event.live_public ? (
        <div className="flex flex-wrap gap-2">
          <ShareButton path={`/directo/${event.live_token}`} text={`Sigue el ${home} - ${away} en directo:`} label="Compartir marcador" className="h-11 flex-1" />
          <Button asChild variant="ghost" className="h-11"><Link href={`/directo/${event.live_token}`} target="_blank">Ver</Link></Button>
        </div>
      ) : null}
      {canSetResult ? (
        <form
          className="flex flex-wrap items-end gap-2 border-t border-primary/10 pt-4"
          action={(form) => run(() => saveResult(event.id, Number(form.get('home')), Number(form.get('away'))))}
        >
          {([['home', home, event.score_home], ['away', away, event.score_away]] as const).map(([name, label, value]) => (
            <label key={name} className="min-w-0 flex-1">
              <span className="mb-1 block truncate text-xs text-muted-foreground">{label}</span>
              <input
                name={name} type="number" inputMode="numeric" min={0} max={999} required defaultValue={value ?? ''}
                className="portal-field-surface h-11 w-full rounded-md border px-3 text-center text-lg font-semibold"
              />
            </label>
          ))}
          <Button type="submit" variant="outline" className="h-11" disabled={pending}>Poner resultado</Button>
        </form>
      ) : null}
    </section>
  );
}
