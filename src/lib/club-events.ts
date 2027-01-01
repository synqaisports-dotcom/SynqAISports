import type { ClubPracticedSport } from '@/lib/club-practiced-sports';
import type { PeriodScore } from '@/lib/sport-scoring';

export type EventKind = 'training' | 'match' | 'other';
export type EventStatus = 'scheduled' | 'live' | 'finished' | 'cancelled';
export type EventResponse = 'yes' | 'no';
export type EventAttendance = 'present' | 'late' | 'absent' | 'excused';

export type ClubEvent = {
  id: string;
  club_id: string;
  team_id: string;
  team_name: string;
  kind: EventKind;
  sport: ClubPracticedSport;
  title: string | null;
  opponent: string | null;
  is_home: boolean;
  starts_at: string;
  ends_at: string;
  meet_at: string | null;
  location: string | null;
  notes: string | null;
  status: EventStatus;
  callup_published_at: string | null;
  score_home: number | null;
  score_away: number | null;
  current_period: number;
  periods: PeriodScore[];
  live_public: boolean;
  live_token: string;
};

export type EventPlayer = {
  player_id: string;
  called: boolean;
  response: EventResponse | null;
  response_note: string | null;
  attendance: EventAttendance | null;
};

export type RosterPlayer = EventPlayer & { name: string; jersey_number: number | null };

export type ScoreRow = { id: string; side: 'home' | 'away'; points: number; period: number };

export type TeamOption = { id: string; name: string; sport: ClubPracticedSport };

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  training: 'Entreno',
  match: 'Partido',
  other: 'Otro',
};

export const ATTENDANCE_LABELS: Record<EventAttendance, string> = {
  present: 'Asiste',
  late: 'Tarde',
  excused: 'Justificada',
  absent: 'Falta',
};

/** Nombres de local y visitante, en ese orden. */
export function eventSides(event: Pick<ClubEvent, 'team_name' | 'opponent' | 'is_home'>): [string, string] {
  const opponent = event.opponent ?? 'Rival';
  return event.is_home ? [event.team_name, opponent] : [opponent, event.team_name];
}

export function eventTitle(event: Pick<ClubEvent, 'kind' | 'title' | 'team_name' | 'opponent' | 'is_home'>): string {
  if (event.kind === 'match') return eventSides(event).join(' - ');
  return event.title || `${EVENT_KIND_LABELS[event.kind]} · ${event.team_name}`;
}

export function eventResult(event: Pick<ClubEvent, 'kind' | 'score_home' | 'score_away'>): string | null {
  if (event.kind !== 'match' || event.score_home === null || event.score_away === null) return null;
  return `${event.score_home} - ${event.score_away}`;
}

export const EVENT_SELECT =
  'id, club_id, team_id, kind, sport, title, opponent, is_home, starts_at, ends_at, meet_at, location, notes, status, callup_published_at, score_home, score_away, current_period, periods, live_public, live_token, synq_teams(name)';

export function mapEvent(row: Record<string, unknown>): ClubEvent {
  const team = (Array.isArray(row.synq_teams) ? row.synq_teams[0] : row.synq_teams) as { name?: string } | null;
  const { synq_teams: _team, ...event } = row;
  return {
    ...(event as Omit<ClubEvent, 'team_name' | 'periods'>),
    periods: Array.isArray(row.periods) ? (row.periods as PeriodScore[]) : [],
    team_name: team?.name ?? 'Equipo',
  };
}
