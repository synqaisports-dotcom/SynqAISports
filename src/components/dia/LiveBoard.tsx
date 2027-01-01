'use client';

import { useEffect, useState } from 'react';
import type { LiveMatch } from '@/lib/club-day-data';
import { eventSides } from '@/lib/club-events';
import { clubDayLabel, clubHour } from '@/lib/club-time';
import { periodLabel, SPORT_SCORING } from '@/lib/sport-scoring';

const POLL_MS = 8000;

export function LiveBoard({ initial, timeZone }: { initial: LiveMatch; timeZone: string }) {
  const [match, setMatch] = useState(initial);
  const over = match.status === 'finished' || match.status === 'cancelled';

  useEffect(() => {
    if (over) return;
    const poll = async () => {
      if (document.hidden) return;
      const response = await fetch(`/api/directo/${match.live_token}`).catch(() => null);
      if (response?.ok) setMatch((await response.json()) as LiveMatch);
    };
    const timer = setInterval(poll, POLL_MS);
    document.addEventListener('visibilitychange', poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [match.live_token, over]);

  const sides = eventSides(match);
  const sets = SPORT_SCORING[match.sport].mode === 'sets';
  const current = match.periods.find((row) => row.period === match.current_period);
  const status =
    match.status === 'finished' ? 'Final'
    : match.status === 'cancelled' ? 'Cancelado'
    : match.status === 'live' ? periodLabel(match.sport, match.current_period)
    : `${clubDayLabel(match.starts_at, timeZone)}, ${clubHour(match.starts_at, timeZone)}`;

  return (
    <section className="rounded-3xl border border-primary/30 bg-card/60 p-5 text-center">
      <p className="inline-flex items-center gap-2 text-sm font-semibold text-primary" aria-live="polite">
        {match.status === 'live' ? <span className="size-2 animate-pulse rounded-full bg-red-500" /> : null}
        {status}
      </p>
      <div className="mt-5 grid grid-cols-2 gap-4">
        {(['home', 'away'] as const).map((side, index) => (
          <div key={side} className="min-w-0">
            <p className="flex min-h-12 items-center justify-center break-words text-base font-medium leading-tight">{sides[index]}</p>
            <p className="mt-2 text-7xl font-bold leading-none tabular-nums">
              {(side === 'home' ? match.score_home : match.score_away) ?? '-'}
            </p>
            {sets && match.status === 'live' ? (
              <p className="mt-2 text-sm text-muted-foreground">Puntos: {current?.[side] ?? 0}</p>
            ) : null}
          </div>
        ))}
      </div>
      {match.periods.length > 1 ? (
        <dl className="mt-6 divide-y divide-primary/10 border-t border-primary/10 text-sm">
          {match.periods.map((row) => (
            <div key={row.period} className="flex justify-between py-2">
              <dt className="text-muted-foreground">{periodLabel(match.sport, row.period)}</dt>
              <dd className="font-semibold tabular-nums">{row.home} - {row.away}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {match.location ? <p className="mt-4 text-sm text-muted-foreground">{match.location}</p> : null}
    </section>
  );
}
