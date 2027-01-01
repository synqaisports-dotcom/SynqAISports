import 'server-only';

import { isDemoActive } from '@/lib/demo';
import type { ClubAnnouncement } from '@/lib/club-announcements';
import {
  EVENT_SELECT,
  mapEvent,
  type ClubEvent,
  type EventPlayer,
  type RosterPlayer,
  type ScoreRow,
  type TeamOption,
} from '@/lib/club-events';
import type { ClubPracticedSport } from '@/lib/club-practiced-sports';
import { parsePracticedSports } from '@/lib/club-practiced-sports';
import type { ClubRegistration, PublicRegistrationForm, RegistrationForm } from '@/lib/club-registrations';
import { DEFAULT_TIME_ZONE } from '@/lib/club-time';
import { DEMO_DAY_TEAMS, demoClubDay, demoEventRoster, publicDemoEvent } from '@/lib/demo-club-day';
import type { FamilyContext } from '@/lib/family-accounts';
import { staticDemoStaffContext } from '@/lib/demo';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

const ANNOUNCEMENT_SELECT = 'id, team_id, title, body, created_at, synq_teams(name)';
const PLAYER_SELECT = 'player_id, called, response, response_note, attendance';

function report(scope: string, error: unknown) {
  if (error) console.error(`[dia a dia] ${scope}`, error);
}

const byStart = (a: ClubEvent, b: ClubEvent) => a.starts_at.localeCompare(b.starts_at);

function mapAnnouncement(row: Record<string, unknown>): ClubAnnouncement {
  const team = (Array.isArray(row.synq_teams) ? row.synq_teams[0] : row.synq_teams) as { name?: string } | null;
  const { synq_teams: _team, ...rest } = row;
  return { ...(rest as Omit<ClubAnnouncement, 'team_name'>), team_name: team?.name ?? null };
}

export async function loadTimeZone(clubId: string): Promise<string> {
  if (await isDemoActive()) return DEFAULT_TIME_ZONE;
  // Las familias no leen la ficha del club, así que esta columna se consulta desde el servidor.
  const client = createServiceClient() ?? (await createClient());
  const { data, error } = await client.from('synq_clubs').select('timezone').eq('id', clubId).maybeSingle();
  report('zona horaria', error);
  return data?.timezone ?? DEFAULT_TIME_ZONE;
}

/** Equipos que el usuario puede gestionar: todos o solo los asignados. */
export async function loadManagedTeams(): Promise<TeamOption[]> {
  if (await isDemoActive()) return DEMO_DAY_TEAMS;
  const supabase = await createClient();
  const { data: ids, error } = await supabase.rpc('synq_user_managed_team_ids');
  report('equipos', error);
  if (!ids?.length) return [];
  const { data } = await supabase
    .from('synq_teams')
    .select('id, name, sport')
    .in('id', ids as string[])
    .eq('active', true)
    .order('name');
  return (data ?? []) as TeamOption[];
}

export async function loadClubEvents(
  clubId: string,
  teamIds: string[] | null,
  from: string,
  to: string
): Promise<ClubEvent[]> {
  if (await isDemoActive()) {
    const { events } = await demoClubDay();
    return events
      .filter((event) => (!teamIds || teamIds.includes(event.team_id)) && event.ends_at >= from && event.starts_at < to)
      .map(publicDemoEvent)
      .sort(byStart);
  }
  const supabase = await createClient();
  let query = supabase
    .from('synq_events')
    .select(EVENT_SELECT)
    .eq('club_id', clubId)
    .gte('ends_at', from)
    .lt('starts_at', to)
    .order('starts_at')
    .limit(500);
  if (teamIds) query = query.in('team_id', teamIds);
  const { data, error } = await query;
  report('agenda', error);
  return (data ?? []).map((row) => mapEvent(row as Record<string, unknown>));
}

export type EventDetail = { event: ClubEvent; canManage: boolean; roster: RosterPlayer[]; scores: ScoreRow[] };

export async function loadEventDetail(eventId: string): Promise<EventDetail | null> {
  if (await isDemoActive()) {
    const event = (await demoClubDay()).events.find((item) => item.id === eventId);
    if (!event) return null;
    return {
      event: publicDemoEvent(event),
      canManage: true,
      roster: demoEventRoster(event),
      scores: structuredClone(event.scores),
    };
  }

  const supabase = await createClient();
  const { data: row } = await supabase.from('synq_events').select(EVENT_SELECT).eq('id', eventId).maybeSingle();
  if (!row) return null;
  const event = mapEvent(row as Record<string, unknown>);
  const canManage = (await loadManagedTeams()).some((team) => team.id === event.team_id);
  if (!canManage) return { event, canManage, roster: [], scores: [] };

  const [rows, scores, members] = await Promise.all([
    supabase.from('synq_event_players').select(PLAYER_SELECT).eq('event_id', eventId),
    supabase.from('synq_event_scores').select('id, side, points, period').eq('event_id', eventId).order('created_at'),
    supabase
      .from('synq_player_team_memberships')
      .select('player_id, jersey_number')
      .eq('team_id', event.team_id)
      .eq('active', true),
  ]);
  report('ficha de evento', rows.error ?? scores.error ?? members.error);

  const saved = new Map((rows.data ?? []).map((item) => [String(item.player_id), item as EventPlayer]));
  const jerseys = new Map((members.data ?? []).map((item) => [String(item.player_id), item.jersey_number]));
  const ids = [...new Set([...saved.keys(), ...jerseys.keys()])];
  const filter = [`team_id.eq.${event.team_id}`, ...(ids.length ? [`id.in.(${ids.join(',')})`] : [])].join(',');
  const { data: players, error } = await supabase
    .from('synq_players')
    .select('id, display_name, jersey_number, active')
    .or(filter)
    .order('display_name');
  report('plantilla', error);

  return {
    event,
    canManage,
    scores: (scores.data ?? []) as ScoreRow[],
    roster: (players ?? [])
      .filter((player) => player.active !== false || saved.has(player.id))
      .map((player) => ({
        called: false,
        response: null,
        response_note: null,
        attendance: null,
        ...saved.get(player.id),
        player_id: player.id,
        name: player.display_name,
        jersey_number: jerseys.get(player.id) ?? player.jersey_number ?? null,
      })),
  };
}

export async function loadClubAnnouncements(clubId: string): Promise<ClubAnnouncement[]> {
  if (await isDemoActive()) {
    return structuredClone((await demoClubDay()).announcements).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('synq_announcements')
    .select(ANNOUNCEMENT_SELECT)
    .eq('club_id', clubId)
    .order('created_at', { ascending: false })
    .limit(50);
  report('avisos', error);
  return (data ?? []).map((row) => mapAnnouncement(row as Record<string, unknown>));
}

// ---------------------------------------------------------------------------
// Familias
// ---------------------------------------------------------------------------

/** Un evento por hijo: dos hermanos en el mismo equipo responden por separado. */
export type FamilyEvent = { event: ClubEvent; player_id: string; player_name: string; row: EventPlayer | null };

export async function loadFamilyEvents(family: FamilyContext): Promise<FamilyEvent[]> {
  const now = new Date();
  const from = new Date(now.getTime() - 3 * 3_600_000).toISOString();
  const to = new Date(now.getTime() + 21 * 86_400_000).toISOString();

  if (await isDemoActive()) {
    const { events } = await demoClubDay();
    const child = family.players[0];
    return events
      .filter((event) => event.team_id === 'demo-team-alevin-a' && event.ends_at >= from && event.starts_at < to)
      .sort(byStart)
      .map((event) => {
        const visible = event.kind !== 'match' || event.callup_published_at;
        const row = visible ? event.players.find((item) => item.player_id === child.id) : undefined;
        return {
          event: publicDemoEvent(event),
          player_id: child.id,
          player_name: child.display_name,
          row: row ? structuredClone(row) : null,
        };
      });
  }

  const ids = family.players.map((player) => player.id);
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const [players, members] = await Promise.all([
    supabase.from('synq_players').select('id, team_id').in('id', ids),
    supabase.from('synq_player_team_memberships').select('player_id, team_id').in('player_id', ids).eq('active', true),
  ]);
  const teamsByPlayer = new Map<string, Set<string>>(ids.map((id) => [id, new Set<string>()]));
  for (const player of players.data ?? []) if (player.team_id) teamsByPlayer.get(player.id)?.add(player.team_id);
  for (const member of members.data ?? []) teamsByPlayer.get(member.player_id)?.add(member.team_id);
  const teamIds = [...new Set([...teamsByPlayer.values()].flatMap((teams) => [...teams]))];
  if (teamIds.length === 0) return [];

  const { data, error } = await supabase
    .from('synq_events')
    .select(EVENT_SELECT)
    .in('team_id', teamIds)
    .gte('ends_at', from)
    .lt('starts_at', to)
    .order('starts_at')
    .limit(100);
  report('agenda de familia', error);
  const events = (data ?? []).map((row) => mapEvent(row as Record<string, unknown>));
  if (events.length === 0) return [];

  const { data: rows } = await supabase
    .from('synq_event_players')
    .select(`event_id, ${PLAYER_SELECT}`)
    .in('event_id', events.map((event) => event.id))
    .in('player_id', ids);
  const saved = new Map((rows ?? []).map((row) => [`${row.event_id}:${row.player_id}`, row as unknown as EventPlayer]));

  return events.flatMap((event) =>
    family.players
      .filter((player) => teamsByPlayer.get(player.id)?.has(event.team_id))
      .map((player) => ({
        event,
        player_id: player.id,
        player_name: player.display_name,
        row: saved.get(`${event.id}:${player.id}`) ?? null,
      }))
  );
}

export async function loadFamilyAnnouncements(family: FamilyContext): Promise<ClubAnnouncement[]> {
  const items = await loadClubAnnouncements(family.club.id);
  const visible = (await isDemoActive())
    ? items.filter((item) => !item.team_id || item.team_id === 'demo-team-alevin-a')
    : items;
  return visible.slice(0, 10);
}

// ---------------------------------------------------------------------------
// Web pública: sale por el servidor y nunca incluye nombres de jugadores
// ---------------------------------------------------------------------------
export type LiveMatch = Pick<
  ClubEvent,
  | 'team_name' | 'opponent' | 'is_home' | 'sport' | 'status' | 'starts_at' | 'location' | 'score_home' | 'score_away'
  | 'current_period' | 'periods' | 'live_token'
>;
export type LiveSponsor = { name: string; logo_url: string | null; url: string | null };
export type LiveClub = { name: string; slug: string; logo_url: string | null; time_zone: string; sponsors: LiveSponsor[] };

function toLive(event: ClubEvent): LiveMatch {
  return {
    team_name: event.team_name, opponent: event.opponent, is_home: event.is_home, sport: event.sport,
    status: event.status, starts_at: event.starts_at, location: event.location, score_home: event.score_home,
    score_away: event.score_away, current_period: event.current_period, periods: event.periods,
    live_token: event.live_token,
  };
}

async function liveClub(column: 'id' | 'slug', value: string): Promise<(LiveClub & { id: string }) | null> {
  const service = createServiceClient();
  if (!service) return null;
  const { data: club } = await service
    .from('synq_clubs')
    .select('id, name, slug, logo_url, timezone')
    .eq(column, value)
    .maybeSingle();
  if (!club) return null;
  const today = new Date().toISOString().slice(0, 10);
  const { data: sponsors } = await service
    .from('synq_sponsors')
    .select('name, logo_url, url')
    .eq('club_id', club.id)
    .eq('active', true)
    .or(`active_from.is.null,active_from.lte.${today}`)
    .or(`active_until.is.null,active_until.gte.${today}`)
    .order('name')
    .limit(12);
  return {
    id: club.id, name: club.name, slug: club.slug, logo_url: club.logo_url,
    time_zone: club.timezone ?? DEFAULT_TIME_ZONE, sponsors: sponsors ?? [],
  };
}

function demoLiveClub(): LiveClub {
  const { club } = staticDemoStaffContext();
  return {
    name: club.name, slug: club.slug, logo_url: club.logo_url, time_zone: DEFAULT_TIME_ZONE,
    sponsors: ['Panadería Sol', 'Talleres Norte', 'Clínica Arce'].map((name) => ({ name, logo_url: null, url: null })),
  };
}

export async function loadLiveMatch(token: string): Promise<LiveMatch | null> {
  if (token.startsWith('demo-')) {
    const event = (await demoClubDay()).events.find((item) => item.live_token === token && item.live_public);
    return event ? toLive(publicDemoEvent(event)) : null;
  }
  const service = createServiceClient();
  if (!service) return null;
  const { data } = await service
    .from('synq_events')
    .select(EVENT_SELECT)
    .eq('live_token', token)
    .eq('live_public', true)
    .maybeSingle();
  return data ? toLive(mapEvent(data as Record<string, unknown>)) : null;
}

export async function loadLivePage(token: string): Promise<{ match: LiveMatch; club: LiveClub } | null> {
  const match = await loadLiveMatch(token);
  if (!match) return null;
  if (token.startsWith('demo-')) return { match, club: demoLiveClub() };
  const service = createServiceClient()!;
  const { data } = await service.from('synq_events').select('club_id').eq('live_token', token).single();
  const club = data ? await liveClub('id', data.club_id) : null;
  return club ? { match, club } : null;
}

export async function loadClubLivePage(slug: string): Promise<{ club: LiveClub; matches: LiveMatch[] } | null> {
  const from = new Date(Date.now() - 8 * 86_400_000).toISOString();
  const to = new Date(Date.now() + 14 * 86_400_000).toISOString();
  const demo = demoLiveClub();
  if (slug === demo.slug) {
    const { events } = await demoClubDay();
    return {
      club: demo,
      matches: events.filter((event) => event.live_public).sort(byStart).map((event) => toLive(publicDemoEvent(event))),
    };
  }
  const club = await liveClub('slug', slug);
  if (!club) return null;
  const { data, error } = await createServiceClient()!
    .from('synq_events')
    .select(EVENT_SELECT)
    .eq('club_id', club.id)
    .eq('kind', 'match')
    .eq('live_public', true)
    .neq('status', 'cancelled')
    .gte('starts_at', from)
    .lt('starts_at', to)
    .order('starts_at')
    .limit(100);
  report('directo del club', error);
  return { club, matches: (data ?? []).map((row) => toLive(mapEvent(row as Record<string, unknown>))) };
}

// ---------------------------------------------------------------------------
// Inscripciones
// ---------------------------------------------------------------------------
const FORM_SELECT = 'token, title, intro, payment_instructions, privacy_text, open';

export async function loadRegistrationDesk(
  clubId: string
): Promise<{ form: RegistrationForm | null; registrations: ClubRegistration[] }> {
  if (await isDemoActive()) {
    const { form, registrations } = await demoClubDay();
    return structuredClone({ form, registrations });
  }
  const supabase = await createClient();
  const [form, registrations] = await Promise.all([
    supabase.from('synq_registration_forms').select(FORM_SELECT).eq('club_id', clubId).maybeSingle(),
    supabase
      .from('synq_registrations')
      .select(
        'id, first_name, last_name, birth_date, sport, is_minor, contact_first_name, contact_last_name, contact_email, contact_phone, notes, image_consent, status, created_at'
      )
      .eq('club_id', clubId)
      .order('created_at', { ascending: false })
      .limit(500),
  ]);
  report('inscripciones', form.error ?? registrations.error);
  return { form: form.data as RegistrationForm | null, registrations: (registrations.data ?? []) as ClubRegistration[] };
}

export async function loadPublicRegistrationForm(
  token: string
): Promise<(PublicRegistrationForm & { club_id: string }) | null> {
  if (token === 'demo') {
    const { club } = staticDemoStaffContext();
    const { form } = await demoClubDay();
    if (!form.open) return null;
    return {
      club_id: club.id, club_name: club.name, club_logo_url: club.logo_url,
      sports: ['football', 'futsal', 'basketball', 'volleyball'] satisfies ClubPracticedSport[],
      title: form.title, intro: form.intro, payment_instructions: form.payment_instructions,
      privacy_text: form.privacy_text ?? '',
    };
  }
  const service = createServiceClient();
  if (!service) return null;
  const { data: form } = await service
    .from('synq_registration_forms')
    .select(`club_id, ${FORM_SELECT}`)
    .eq('token', token)
    .eq('open', true)
    .maybeSingle();
  if (!form) return null;
  const { data: club } = await service
    .from('synq_clubs')
    .select('name, logo_url, practiced_sports')
    .eq('id', form.club_id)
    .single();
  if (!club) return null;
  return {
    club_id: form.club_id, club_name: club.name, club_logo_url: club.logo_url,
    sports: parsePracticedSports(club.practiced_sports), title: form.title, intro: form.intro,
    payment_instructions: form.payment_instructions, privacy_text: form.privacy_text ?? '',
  };
}
