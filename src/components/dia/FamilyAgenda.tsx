'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { Clock, MapPin } from 'lucide-react';
import { respondEvent } from '@/app/actions/club-events';
import { DAY_FIELD_CLASS, DayEmpty } from '@/components/dia/fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { FamilyEvent } from '@/lib/club-day-data';
import { eventResult, eventTitle, type EventResponse } from '@/lib/club-events';
import { clubDayLabel, clubHour } from '@/lib/club-time';

export function FamilyAgenda({ items, timeZone, severalPlayers }: {
  items: FamilyEvent[];
  timeZone: string;
  severalPlayers: boolean;
}) {
  if (items.length === 0) return <DayEmpty>No hay nada previsto en las próximas semanas.</DayEmpty>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {items.map((item) => (
        <FamilyEventCard key={`${item.event.id}:${item.player_id}`} item={item} timeZone={timeZone} severalPlayers={severalPlayers} />
      ))}
    </ul>
  );
}

function FamilyEventCard({ item, timeZone, severalPlayers }: { item: FamilyEvent; timeZone: string; severalPlayers: boolean }) {
  const { event, row } = item;
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const isMatch = event.kind === 'match';
  const called = Boolean(row?.called);
  const open = event.status === 'scheduled' && Date.parse(event.starts_at) > Date.now();
  const canAnswer = open && (!isMatch || (called && Boolean(event.callup_published_at)));
  const result = eventResult(event);
  const answered = row?.response ?? null;

  function answer(response: EventResponse) {
    startTransition(async () => {
      const state = await respondEvent(event.id, item.player_id, response, response === 'no' ? note : '');
      setError(state.ok ? '' : state.message);
      if (state.ok) {
        setAsking(false);
        setEditing(false);
      }
    });
  }

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-primary/20 bg-card/60 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary">{clubDayLabel(event.starts_at, timeZone)}</p>
          <h3 className="font-medium leading-snug">{eventTitle(event)}</h3>
          {severalPlayers ? <p className="text-sm text-muted-foreground">{item.player_name}</p> : null}
        </div>
        {result ? <p className="shrink-0 text-xl font-bold tabular-nums">{result}</p> : null}
        {event.status === 'cancelled' ? <Badge variant="destructive">Cancelado</Badge> : null}
      </div>
      <div className="space-y-1 text-sm text-muted-foreground">
        <p className="flex items-center gap-2">
          <Clock className="size-4 shrink-0" />
          {clubHour(event.starts_at, timeZone)} a {clubHour(event.ends_at, timeZone)}
          {event.meet_at ? ` · Llegada ${clubHour(event.meet_at, timeZone)}` : ''}
        </p>
        {event.location ? (
          <p className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0" />
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`}
              target="_blank" rel="noreferrer" className="underline underline-offset-4"
            >
              {event.location}
            </a>
          </p>
        ) : null}
        {event.notes ? <p className="whitespace-pre-line text-foreground">{event.notes}</p> : null}
      </div>

      {isMatch && open && !called ? (
        <p className="text-sm text-muted-foreground">
          {event.callup_published_at ? 'No está en la convocatoria.' : 'Convocatoria pendiente.'}
        </p>
      ) : null}
      {event.live_public && event.status === 'live' ? (
        <Button asChild className="h-11"><Link href={`/directo/${event.live_token}`}>Ver marcador en directo</Link></Button>
      ) : null}

      {canAnswer ? (
        <div className="mt-auto space-y-2">
          {answered && !editing ? (
            <div className="flex items-center justify-between gap-2">
              <p className={answered === 'yes' ? 'text-sm font-medium text-emerald-400' : 'text-sm font-medium text-amber-400'}>
                {answered === 'yes' ? (isMatch ? 'Confirmado: va' : 'Va') : `No va${row?.response_note ? `: ${row.response_note}` : ''}`}
              </p>
              <Button variant="ghost" className="h-11" onClick={() => setEditing(true)}>Cambiar</Button>
            </div>
          ) : asking ? (
            <div className="space-y-2">
              <input
                autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={200}
                placeholder="Motivo (opcional)" aria-label="Motivo" className={DAY_FIELD_CLASS}
              />
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-11" onClick={() => setAsking(false)}>Volver</Button>
                <Button className="h-11" disabled={pending} onClick={() => answer('no')}>Enviar: no va</Button>
              </div>
            </div>
          ) : isMatch || editing ? (
            <div className="grid grid-cols-2 gap-2">
              <Button className="h-11" disabled={pending} onClick={() => answer('yes')}>Va</Button>
              <Button variant="outline" className="h-11" disabled={pending} onClick={() => setAsking(true)}>No va</Button>
            </div>
          ) : (
            <Button variant="outline" className="h-11 w-full" disabled={pending} onClick={() => setAsking(true)}>Avisar de que no va</Button>
          )}
          {error ? <p role="status" className="text-sm text-destructive">{error}</p> : null}
        </div>
      ) : null}
    </li>
  );
}
