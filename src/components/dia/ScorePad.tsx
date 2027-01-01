'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CloudOff, RotateCcw } from 'lucide-react';
import { sendScore, type ScoreCommand } from '@/app/actions/club-events';
import { ShareButton } from '@/components/dia/ShareButton';
import { Button } from '@/components/ui/button';
import { eventSides, type ClubEvent, type ScoreRow } from '@/lib/club-events';
import { computeScore, periodLabel, SPORT_SCORING } from '@/lib/sport-scoring';

const RETRY_MS = 4000;

function applyCommands(
  base: { scores: ScoreRow[]; period: number; status: ClubEvent['status'] },
  commands: ScoreCommand[]
) {
  let { scores, period, status } = base;
  for (const command of commands) {
    if (command.type === 'add') {
      const { type: _type, ...row } = command;
      if (!scores.some((item) => item.id === row.id)) scores = [...scores, row];
    } else if (command.type === 'undo') {
      scores = scores.filter((row) => row.id !== command.id);
    } else {
      period = command.period;
      status = command.status;
    }
  }
  return { scores, period, status };
}

/**
 * Marcador para llevar desde la banda. Cada toque se ve al momento y entra en una cola guardada
 * en el móvil: si no hay cobertura, se envía cuando vuelve, en el mismo orden.
 */
export function ScorePad({ event, initialScores }: { event: ClubEvent; initialScores: ScoreRow[] }) {
  const storageKey = `synq-marcador-${event.id}`;
  const scoring = SPORT_SCORING[event.sport];
  const [base, setBase] = useState({ scores: initialScores, period: event.current_period, status: event.status });
  const [queue, setQueue] = useState<ScoreCommand[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const queueRef = useRef<ScoreCommand[]>([]);
  const sending = useRef(false);

  const store = useCallback((next: ScoreCommand[]) => {
    queueRef.current = next;
    setQueue(next);
    try {
      if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
    } catch {
      // Sin almacenamiento (modo privado) la cola vive solo en memoria.
    }
  }, [storageKey]);

  const flush = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    while (queueRef.current.length) {
      const [command] = queueRef.current;
      const result = await sendScore(event.id, command).catch(() => null);
      if (!result?.ok) {
        setProblem(result ? result.message : 'Sin conexión.');
        break;
      }
      setProblem(null);
      setBase((current) => applyCommands(current, [command]));
      store(queueRef.current.slice(1));
    }
    sending.current = false;
  }, [event.id, store]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) store(JSON.parse(saved) as ScoreCommand[]);
    } catch {
      localStorage.removeItem(storageKey);
    }
    void flush();
    const timer = setInterval(() => void flush(), RETRY_MS);
    return () => clearInterval(timer);
  }, [flush, store, storageKey]);

  const { scores, period, status } = useMemo(() => applyCommands(base, queue), [base, queue]);
  const finished = status === 'finished';
  const score = computeScore(event.sport, scores, period, finished);
  const current = score.periods.find((row) => row.period === period) ?? { home: 0, away: 0 };
  const sets = scoring.mode === 'sets';
  const sides = eventSides(event);
  const last = scores.at(-1);

  function push(...commands: ScoreCommand[]) {
    store([...queueRef.current, ...commands]);
    void flush();
  }

  function add(side: 'home' | 'away', points: number) {
    const tap: ScoreCommand = { type: 'add', id: crypto.randomUUID(), side, points, period };
    if (status === 'live') push(tap);
    else push({ type: 'period', period, status: 'live' }, tap);
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/portal/agenda/${event.id}`} className="inline-flex h-11 items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="size-4" />Partido
        </Link>
        {event.live_public ? (
          <ShareButton path={`/directo/${event.live_token}`} text={`Sigue el ${sides.join(' - ')} en directo:`} label="Compartir" />
        ) : null}
      </div>

      <div className="text-center">
        <p className="text-sm font-semibold text-primary">
          {finished ? 'Final' : status === 'live' ? periodLabel(event.sport, period) : 'Sin empezar'}
        </p>
        {problem ? (
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-amber-400" role="status">
            <CloudOff className="size-3.5" />{problem} Por enviar: {queue.length}. Puedes seguir anotando.
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {(['home', 'away'] as const).map((side, index) => (
          <section key={side} className="flex flex-col gap-3 rounded-2xl border border-primary/25 bg-card/60 p-3 text-center">
            <h2 className="line-clamp-2 min-h-10 text-sm font-medium leading-tight">{sides[index]}</h2>
            <p className="text-6xl font-bold leading-none tabular-nums" aria-live="polite">
              {sets && !finished ? current[side] : score[side]}
            </p>
            {sets ? <p className="text-sm text-muted-foreground">Sets: {score[side]}</p> : null}
            {finished ? null : (
              <div className="grid gap-2">
                {scoring.points.map((option) => (
                  <Button
                    key={option.value} type="button" className="h-16 text-lg font-bold" onClick={() => add(side, option.value)}
                    aria-label={`${option.label} para ${sides[index]}`}
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {finished ? (
        <Button variant="outline" className="h-12" onClick={() => push({ type: 'period', period, status: 'live' })}>Reabrir partido</Button>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-12" disabled={!last} onClick={() => last && push({ type: 'undo', id: last.id })}>
            <RotateCcw />Deshacer
          </Button>
          {status === 'live' ? (
            <Button
              variant="outline" className="h-12" disabled={period >= 20 || (sets && period >= scoring.period.count)}
              onClick={() => push({ type: 'period', period: period + 1, status: 'live' })}
            >
              {sets ? 'Cerrar set' : `Pasar a ${periodLabel(event.sport, period + 1).toLowerCase()}`}
            </Button>
          ) : (
            <Button className="h-12" onClick={() => push({ type: 'period', period, status: 'live' })}>Empezar</Button>
          )}
          {period > 1 ? (
            <Button variant="ghost" className="h-12" onClick={() => push({ type: 'period', period: period - 1, status: 'live' })}>
              Volver a {periodLabel(event.sport, period - 1).toLowerCase()}
            </Button>
          ) : null}
          {status === 'live' ? (
            <Button
              variant={confirmEnd ? 'destructive' : 'ghost'} className="h-12"
              onClick={() => {
                if (!confirmEnd) return setConfirmEnd(true);
                setConfirmEnd(false);
                push({ type: 'period', period, status: 'finished' });
              }}
            >
              {confirmEnd ? 'Pulsa otra vez para terminar' : 'Terminar partido'}
            </Button>
          ) : null}
        </div>
      )}

      {score.periods.length > 1 ? (
        <dl className="divide-y divide-primary/10 rounded-xl border border-primary/15 text-sm">
          {score.periods.map((row) => (
            <div key={row.period} className="flex justify-between px-3 py-2">
              <dt className="text-muted-foreground">{periodLabel(event.sport, row.period)}</dt>
              <dd className="font-semibold tabular-nums">{row.home} - {row.away}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}
