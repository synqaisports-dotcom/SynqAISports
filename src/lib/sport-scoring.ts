import type { ClubPracticedSport } from '@/lib/club-practiced-sports';

export type SportScoring = {
  points: { value: number; label: string }[];
  /** «sets»: el resultado son los sets ganados. Debe coincidir con synq_event_recompute. */
  mode: 'total' | 'sets';
  period: { name: string; feminine: boolean; count: number };
  /** Cómo se llama el tiempo extra; null si no existe. */
  extra: string | null;
};

const GOAL = [{ value: 1, label: 'Gol' }];

export const SPORT_SCORING: Record<ClubPracticedSport, SportScoring> = {
  football: { points: GOAL, mode: 'total', period: { name: 'parte', feminine: true, count: 2 }, extra: 'Prórroga' },
  futsal: { points: GOAL, mode: 'total', period: { name: 'parte', feminine: true, count: 2 }, extra: 'Prórroga' },
  handball: { points: GOAL, mode: 'total', period: { name: 'parte', feminine: true, count: 2 }, extra: 'Prórroga' },
  waterpolo: { points: GOAL, mode: 'total', period: { name: 'cuarto', feminine: false, count: 4 }, extra: 'Prórroga' },
  basketball: {
    points: [
      { value: 1, label: '+1' },
      { value: 2, label: '+2' },
      { value: 3, label: '+3' },
    ],
    mode: 'total',
    period: { name: 'cuarto', feminine: false, count: 4 },
    extra: 'Prórroga',
  },
  volleyball: {
    points: [{ value: 1, label: 'Punto' }],
    mode: 'sets',
    period: { name: 'set', feminine: false, count: 5 },
    extra: null,
  },
};

export type PeriodScore = { period: number; home: number; away: number };
export type ScoreTap = { side: 'home' | 'away'; points: number; period: number };

export function periodLabel(sport: ClubPracticedSport, period: number): string {
  const { period: info, extra } = SPORT_SCORING[sport];
  if (period > info.count && extra) {
    const overtime = period - info.count;
    return overtime === 1 ? extra : `${extra} ${overtime}`;
  }
  return info.name === 'set' ? `Set ${period}` : `${period}.${info.feminine ? 'ª' : 'º'} ${info.name}`;
}

/** Mismo cálculo que hace la base de datos, para responder al instante y para la demo. */
export function computeScore(
  sport: ClubPracticedSport,
  taps: ScoreTap[],
  currentPeriod: number,
  finished: boolean
): { home: number; away: number; periods: PeriodScore[] } {
  const byPeriod = new Map<number, PeriodScore>();
  for (const tap of taps) {
    const row = byPeriod.get(tap.period) ?? { period: tap.period, home: 0, away: 0 };
    row[tap.side] += tap.points;
    byPeriod.set(tap.period, row);
  }
  const periods = [...byPeriod.values()].sort((a, b) => a.period - b.period);
  if (SPORT_SCORING[sport].mode === 'sets') {
    const closed = periods.filter((row) => row.period < currentPeriod || finished);
    return {
      home: closed.filter((row) => row.home > row.away).length,
      away: closed.filter((row) => row.away > row.home).length,
      periods,
    };
  }
  return {
    home: periods.reduce((sum, row) => sum + row.home, 0),
    away: periods.reduce((sum, row) => sum + row.away, 0),
    periods,
  };
}
