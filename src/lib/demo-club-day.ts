import 'server-only';

import { cookies } from 'next/headers';
import { DEMO_CANTERA_TEAMS } from '@/lib/cantera-teams';
import type { ClubAnnouncement } from '@/lib/club-announcements';
import type { ClubEvent, EventPlayer, EventResponse, RosterPlayer, ScoreRow, TeamOption } from '@/lib/club-events';
import type { ClubPracticedSport } from '@/lib/club-practiced-sports';
import type { ClubRegistration, RegistrationForm } from '@/lib/club-registrations';
import { addDays, clubDate, clubTimeToIso, DEFAULT_TIME_ZONE } from '@/lib/club-time';
import { DEMO_SESSION_COOKIE, getDemoClubIdFallback } from '@/lib/demo-constants';
import { computeScore } from '@/lib/sport-scoring';

type DemoEvent = ClubEvent & { players: EventPlayer[]; scores: ScoreRow[]; scored_live: boolean };

export type DemoClubDay = {
  events: DemoEvent[];
  announcements: ClubAnnouncement[];
  form: RegistrationForm;
  registrations: ClubRegistration[];
};

export const DEMO_DAY_TEAMS: TeamOption[] = [
  ...DEMO_CANTERA_TEAMS.map((team) => ({
    id: team.id,
    name: team.name,
    sport: team.sport as ClubPracticedSport,
  })),
  { id: 'demo-team-basket', name: 'Cadete Baloncesto', sport: 'basketball' },
  { id: 'demo-team-voley', name: 'Juvenil Voleibol', sport: 'volleyball' },
];

const ROSTER = [
  'Alejandro Castro', 'Bruno Gil', 'Carla Soto', 'Daniel Ortiz', 'Elena Prieto', 'Fabio Reyes', 'Gael Marín',
  'Héctor Lara', 'Irene Campos', 'Javier Peña', 'Lucía Ramos', 'Mario Santos', 'Nora Vidal', 'Óscar Cano',
];

export function demoRoster(teamId: string): { id: string; name: string; jersey_number: number }[] {
  return ROSTER.map((name, index) => ({
    // El primero del Alevín A es el hijo de la familia de ejemplo.
    id: index === 0 && teamId === 'demo-team-alevin-a' ? 'demo-pl-ale-1' : `${teamId}-p${index + 1}`,
    name,
    jersey_number: index + 1,
  }));
}

function buildSeed(): DemoClubDay {
  const today = clubDate(new Date(), DEFAULT_TIME_ZONE);
  const at = (days: number, time: string) => clubTimeToIso(addDays(today, days), time, DEFAULT_TIME_ZONE)!;
  const shift = (iso: string, minutes: number) => new Date(Date.parse(iso) + minutes * 60_000).toISOString();

  const event = (
    id: string,
    teamId: string,
    kind: ClubEvent['kind'],
    startsAt: string,
    extra: Partial<DemoEvent> = {}
  ): DemoEvent => {
    const team = DEMO_DAY_TEAMS.find((item) => item.id === teamId)!;
    return {
      id, club_id: getDemoClubIdFallback(), team_id: teamId, team_name: team.name, kind, sport: team.sport,
      title: null, opponent: null, is_home: true, starts_at: startsAt, ends_at: shift(startsAt, 90), meet_at: null,
      location: 'Campo municipal', notes: null, status: 'scheduled', callup_published_at: null, score_home: null,
      score_away: null, current_period: 1, periods: [], live_public: kind === 'match', live_token: `demo-${id}`,
      players: [], scores: [], scored_live: false, ...extra,
    };
  };
  const taps = (rows: [side: 'home' | 'away', points: number, period: number][]): ScoreRow[] =>
    rows.map(([side, points, period], index) => ({ id: `seed-${index}`, side, points, period }));

  const answers: (EventResponse | null)[] = [null, 'yes', 'yes', 'yes', 'no', 'yes', 'yes', null, 'yes', 'yes', 'yes', 'yes'];
  const liveStart = shift(new Date().toISOString(), -35);

  const events = [
    event('partido-sabado', 'demo-team-alevin-a', 'match', at(2, '11:00'), {
      opponent: 'CD Ribera', callup_published_at: at(-1, '20:00'), meet_at: at(2, '10:15'),
      notes: 'Llevar las dos equipaciones.',
      players: demoRoster('demo-team-alevin-a').map((player, index) => ({
        player_id: player.id, called: index < 12, response: answers[index] ?? null,
        response_note: answers[index] === 'no' ? 'Viaje familiar' : null, attendance: null,
      })),
    }),
    event('entreno-1', 'demo-team-alevin-a', 'training', at(1, '18:00')),
    event('entreno-2', 'demo-team-alevin-a', 'training', at(3, '18:00')),
    event('entreno-3', 'demo-team-infantil-a', 'training', at(1, '19:30')),
    event('directo-basket', 'demo-team-basket', 'match', liveStart, {
      opponent: 'CB Lago', location: 'Pabellón', status: 'live', current_period: 3, scored_live: true,
      scores: taps([
        ['home', 2, 1], ['away', 3, 1], ['home', 3, 1], ['home', 2, 1], ['away', 2, 1], ['away', 1, 1], ['home', 2, 1],
        ['away', 2, 2], ['away', 2, 2], ['home', 3, 2], ['home', 1, 2], ['away', 3, 2], ['home', 2, 2],
        ['home', 2, 3], ['away', 2, 3],
      ]),
    }),
    event('partido-voley', 'demo-team-voley', 'match', at(-1, '17:00'), {
      opponent: 'CV Norte', location: 'Pabellón', status: 'finished', score_home: 3, score_away: 1,
      periods: [
        { period: 1, home: 25, away: 19 }, { period: 2, home: 22, away: 25 },
        { period: 3, home: 25, away: 21 }, { period: 4, home: 25, away: 17 },
      ],
      current_period: 4,
    }),
    event('partido-infantil', 'demo-team-infantil-a', 'match', at(-1, '12:00'), {
      opponent: 'Atlético Puerto', is_home: false, location: 'Campo del Puerto', status: 'finished',
      score_home: 1, score_away: 2,
    }),
  ];
  for (const item of events) if (item.scored_live) recomputeDemoScore(item);

  return {
    events,
    announcements: [
      {
        id: 'aviso-1', team_id: null, team_name: null, title: 'Fotos oficiales de la temporada',
        body: 'El jueves de 17:30 a 20:00 en el campo municipal. Venid con la primera equipación.', created_at: at(-1, '19:00'),
      },
      {
        id: 'aviso-2', team_id: 'demo-team-alevin-a', team_name: 'Alevín A', title: 'Cambio de campo mañana',
        body: 'Entrenamos en el campo 2. La hora no cambia.', created_at: at(0, '09:00'),
      },
    ],
    form: {
      token: 'demo', title: 'Inscripción temporada 2026-27', open: true,
      intro: 'Rellena la solicitud y el club te confirmará la plaza.',
      payment_instructions: 'Al confirmar la plaza, la oficina del club te enviará la cuota y cómo abonarla.',
      privacy_text:
        'Texto de ejemplo. Club Demo SynqAI trata estos datos para gestionar la inscripción. Puedes pedir su acceso, corrección o borrado en demo@synqai.test.',
    },
    registrations: [
      {
        id: 'alta-1', first_name: 'Martina', last_name: 'Rubio', birth_date: '2016-04-12', sport: 'football', is_minor: true,
        contact_first_name: 'Laura', contact_last_name: 'Rubio', contact_email: 'laura@example.com',
        contact_phone: '600 000 001', notes: 'Jugó dos años en el colegio.', image_consent: true, status: 'new',
        created_at: at(-1, '16:20'),
      },
      {
        id: 'alta-2', first_name: 'Izan', last_name: 'Molina', birth_date: '2012-09-30', sport: 'basketball', is_minor: true,
        contact_first_name: 'Pedro', contact_last_name: 'Molina', contact_email: 'pedro@example.com',
        contact_phone: '600 000 002', notes: null, image_consent: false, status: 'new', created_at: at(0, '08:45'),
      },
    ],
  };
}

export function recomputeDemoScore(event: DemoEvent) {
  const score = computeScore(event.sport, event.scores, event.current_period, event.status === 'finished');
  event.score_home = score.home;
  event.score_away = score.away;
  event.periods = score.periods;
  event.scored_live = true;
}

const MAX_VISITORS = 200;
const registry = globalThis as typeof globalThis & { __synqDemoDay?: Map<string, DemoClubDay> };

/** Vive en la memoria del servidor: se pierde al reiniciar y cada visitante tiene la suya. */
export async function demoClubDay(): Promise<DemoClubDay> {
  const visitors = (registry.__synqDemoDay ??= new Map());
  const key = (await cookies()).get(DEMO_SESSION_COOKIE)?.value ?? 'shared';
  let day = visitors.get(key);
  if (!day) {
    if (visitors.size >= MAX_VISITORS) visitors.delete(visitors.keys().next().value!);
    day = buildSeed();
    visitors.set(key, day);
  }
  return day;
}

export function demoEventPlayer(event: DemoEvent, playerId: string): EventPlayer {
  let row = event.players.find((item) => item.player_id === playerId);
  if (!row) {
    row = { player_id: playerId, called: false, response: null, response_note: null, attendance: null };
    event.players.push(row);
  }
  return row;
}

export function demoEventRoster(event: DemoEvent): RosterPlayer[] {
  return demoRoster(event.team_id).map((player) => ({
    called: false,
    response: null,
    response_note: null,
    attendance: null,
    ...event.players.find((row) => row.player_id === player.id),
    player_id: player.id,
    name: player.name,
    jersey_number: player.jersey_number,
  }));
}

/** Copia sin los campos internos de la demo. */
export function publicDemoEvent(event: DemoEvent): ClubEvent {
  const { players: _players, scores: _scores, scored_live: _live, ...rest } = event;
  return structuredClone(rest);
}
