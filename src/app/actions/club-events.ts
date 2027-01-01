'use server';

import { revalidatePath } from 'next/cache';
import { requireClubId, requireUserId } from '@/lib/auth-staff';
import { loadManagedTeams, loadTimeZone } from '@/lib/club-day-data';
import type { EventAttendance, EventKind, EventResponse, EventStatus } from '@/lib/club-events';
import { addDays, CLUB_TIME_ZONES, clubDate, clubTimeToIso } from '@/lib/club-time';
import { isDemoActive } from '@/lib/demo';
import {
  DEMO_DAY_TEAMS,
  demoClubDay,
  demoEventPlayer,
  demoRoster,
  recomputeDemoScore,
} from '@/lib/demo-club-day';
import { createClient } from '@/lib/supabase/server';
import { DEMO_TEAM_SETUP } from '@/lib/team-setup';

export type DayState = { ok: boolean; message: string; id?: string };

const UNAUTHORIZED: DayState = { ok: false, message: 'Tu sesión ha caducado. Vuelve a entrar.' };
const FAILED: DayState = { ok: false, message: 'No se ha podido guardar. Inténtalo de nuevo.' };
const OK: DayState = { ok: true, message: '' };
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const text = (form: FormData, name: string, max: number) =>
  String(form.get(name) ?? '').trim().slice(0, max) || null;

function failed(scope: string, error: unknown): DayState {
  console.error(`[dia a dia] ${scope}`, error);
  return FAILED;
}

function refresh(eventId?: string) {
  revalidatePath('/portal/agenda');
  revalidatePath('/familias');
  if (eventId) revalidatePath(`/portal/agenda/${eventId}`);
}

async function demoEvent(eventId: string) {
  return (await demoClubDay()).events.find((event) => event.id === eventId) ?? null;
}

/** Cambia un evento. La base de datos devuelve 0 filas si el usuario no gestiona ese equipo. */
async function patchEvent(eventId: string, patch: Record<string, unknown>): Promise<DayState> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('synq_events').update(patch).eq('id', eventId).select('id');
  if (error) return failed('evento', error);
  return data.length ? OK : { ok: false, message: 'No gestionas este equipo.' };
}

export async function saveEvent(_prev: DayState, form: FormData): Promise<DayState> {
  const clubId = await requireClubId();
  if (!clubId) return UNAUTHORIZED;

  const id = String(form.get('id') ?? '');
  const kind = String(form.get('kind') ?? '') as EventKind;
  const teamId = String(form.get('teamId') ?? '');
  const team = (await loadManagedTeams()).find((item) => item.id === teamId);
  if (!team) return { ok: false, message: 'Elige uno de tus equipos.' };
  if (!['training', 'match', 'other'].includes(kind)) return FAILED;

  const timeZone = await loadTimeZone(clubId);
  const date = String(form.get('date') ?? '');
  const startsAt = clubTimeToIso(date, String(form.get('start') ?? ''), timeZone);
  let endsAt = clubTimeToIso(date, String(form.get('end') ?? ''), timeZone);
  const meetAt = clubTimeToIso(date, String(form.get('meet') ?? ''), timeZone);
  if (!startsAt || !endsAt) return { ok: false, message: 'Revisa la fecha y las horas.' };
  // Un final anterior al inicio es que termina pasada la medianoche.
  if (endsAt <= startsAt) endsAt = clubTimeToIso(addDays(date, 1), String(form.get('end')), timeZone)!;
  if (meetAt && meetAt > startsAt) return { ok: false, message: 'La hora de llegada debe ser anterior al inicio.' };

  const opponent = kind === 'match' ? text(form, 'opponent', 80) : null;
  if (kind === 'match' && !opponent) return { ok: false, message: 'Escribe el rival.' };
  const title = kind === 'other' ? text(form, 'title', 120) : null;
  if (kind === 'other' && !title) return { ok: false, message: 'Escribe un título.' };

  const values = {
    kind,
    team_id: team.id,
    sport: team.sport,
    opponent,
    title,
    is_home: form.get('venue') !== 'away',
    starts_at: startsAt,
    ends_at: endsAt,
    meet_at: meetAt,
    location: text(form, 'location', 160),
    notes: text(form, 'notes', 1000),
  };

  if (await isDemoActive()) {
    const day = await demoClubDay();
    const existing = day.events.find((event) => event.id === id);
    if (existing) {
      if (existing.team_id !== team.id) existing.players = [];
      Object.assign(existing, values, { team_name: team.name });
      refresh(id);
      return { ...OK, id };
    }
    const newId = crypto.randomUUID();
    day.events.push({
      ...values, id: newId, club_id: clubId, team_name: team.name, status: 'scheduled', callup_published_at: null,
      score_home: null, score_away: null, current_period: 1, periods: [], live_public: false,
      live_token: `demo-${newId}`, players: [], scores: [], scored_live: false,
    });
    refresh();
    return { ...OK, id: newId };
  }

  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from('synq_events').update(values).eq('id', id).select('id').maybeSingle()
    : await supabase
        .from('synq_events')
        .insert({ ...values, club_id: clubId, created_by: await requireUserId() })
        .select('id')
        .maybeSingle();
  if (error?.code === '23505') return { ok: false, message: 'Ese equipo ya tiene algo igual a esa hora.' };
  if (error || !data) return failed('guardar evento', error);
  refresh(data.id);
  return { ...OK, id: data.id };
}

/** Crea los entrenos de las próximas semanas a partir del horario del equipo. */
export async function generateTrainings(_prev: DayState, form: FormData): Promise<DayState> {
  const clubId = await requireClubId();
  if (!clubId) return UNAUTHORIZED;
  const teamId = String(form.get('teamId') ?? '');
  const weeks = Math.min(Math.max(Number(form.get('weeks')) || 4, 1), 20);
  const team = (await loadManagedTeams()).find((item) => item.id === teamId);
  if (!team) return { ok: false, message: 'Elige uno de tus equipos.' };

  const demo = await isDemoActive();
  const supabase = await createClient();
  let schedule: { days: string; start: string; end: string; location: string | null } | null = null;
  if (demo) {
    const setup = DEMO_TEAM_SETUP[teamId];
    if (setup) {
      schedule = { days: setup.training_days, start: setup.training_start, end: setup.training_end, location: 'Campo municipal' };
    }
  } else {
    const { data } = await supabase
      .from('synq_teams')
      .select('training_days, training_start, training_end, synq_facilities!training_facility_id(name)')
      .eq('id', teamId)
      .maybeSingle();
    const facility = (Array.isArray(data?.synq_facilities) ? data.synq_facilities[0] : data?.synq_facilities) as
      | { name?: string }
      | null
      | undefined;
    if (data) {
      schedule = {
        days: data.training_days ?? '',
        start: String(data.training_start ?? '').slice(0, 5),
        end: String(data.training_end ?? '').slice(0, 5),
        location: facility?.name ?? null,
      };
    }
  }
  const days = new Set((schedule?.days ?? '').split(',').map((day) => day.trim()).filter(Boolean));
  if (!schedule || days.size === 0 || !schedule.start || !schedule.end) {
    return { ok: false, message: `${team.name} no tiene días y horas de entreno. Ponlos en Cantera → Equipos.` };
  }

  const timeZone = await loadTimeZone(clubId);
  const now = new Date().toISOString();
  const today = clubDate(now, timeZone);
  const slots: { starts_at: string; ends_at: string }[] = [];
  for (let offset = 0; offset < weeks * 7; offset += 1) {
    const date = addDays(today, offset);
    if (!days.has(WEEKDAYS[new Date(`${date}T12:00:00Z`).getUTCDay()])) continue;
    const starts_at = clubTimeToIso(date, schedule.start, timeZone);
    const ends_at = clubTimeToIso(date, schedule.end, timeZone);
    if (starts_at && ends_at && ends_at > starts_at && starts_at > now) slots.push({ starts_at, ends_at });
  }
  if (slots.length === 0) return { ok: false, message: 'No hay entrenos que crear en esas semanas.' };

  let created = 0;
  if (demo) {
    const day = await demoClubDay();
    for (const slot of slots) {
      if (day.events.some((e) => e.team_id === teamId && e.kind === 'training' && e.starts_at === slot.starts_at)) continue;
      const id = crypto.randomUUID();
      day.events.push({
        ...slot, id, club_id: clubId, team_id: teamId, team_name: team.name, kind: 'training', sport: team.sport,
        title: null, opponent: null, is_home: true, meet_at: null, location: schedule.location, notes: null,
        status: 'scheduled', callup_published_at: null, score_home: null, score_away: null, current_period: 1,
        periods: [], live_public: false, live_token: `demo-${id}`, players: [], scores: [], scored_live: false,
      });
      created += 1;
    }
  } else {
    const created_by = await requireUserId();
    const { data, error } = await supabase
      .from('synq_events')
      .upsert(
        slots.map((slot) => ({
          ...slot, club_id: clubId, team_id: teamId, kind: 'training', sport: team.sport, location: schedule.location, created_by,
        })),
        { onConflict: 'team_id,kind,starts_at', ignoreDuplicates: true }
      )
      .select('id');
    if (error) return failed('generar entrenos', error);
    created = data.length;
  }
  refresh();
  return {
    ok: true,
    message: created === 0 ? 'Esos entrenos ya estaban creados.' : `${created} ${created === 1 ? 'entreno creado' : 'entrenos creados'}.`,
  };
}

async function patchPlayers(
  eventId: string,
  playerIds: string[],
  patch: { called?: boolean; attendance?: EventAttendance | null }
): Promise<DayState> {
  const clubId = await requireClubId();
  if (!clubId) return UNAUTHORIZED;
  if (playerIds.length === 0) return OK;
  if (await isDemoActive()) {
    const event = await demoEvent(eventId);
    if (!event) return FAILED;
    const valid = new Set(demoRoster(event.team_id).map((player) => player.id));
    for (const id of playerIds) if (valid.has(id)) Object.assign(demoEventPlayer(event, id), patch);
  } else {
    const supabase = await createClient();
    const { error } = await supabase
      .from('synq_event_players')
      .upsert(playerIds.map((player_id) => ({ event_id: eventId, player_id, club_id: clubId, ...patch })));
    if (error) return failed('jugadores del evento', error);
  }
  refresh(eventId);
  return OK;
}

export async function setCalled(eventId: string, playerIds: string[], called: boolean): Promise<DayState> {
  return patchPlayers(eventId, playerIds.slice(0, 200), { called: called === true });
}

export async function setAttendance(
  eventId: string,
  playerIds: string[],
  attendance: EventAttendance | null
): Promise<DayState> {
  if (attendance && !['present', 'late', 'absent', 'excused'].includes(attendance)) return FAILED;
  return patchPlayers(eventId, playerIds.slice(0, 200), { attendance });
}

export async function publishCallup(eventId: string, publish: boolean): Promise<DayState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  const callup_published_at = publish ? new Date().toISOString() : null;
  let result = OK;
  if (await isDemoActive()) {
    const event = await demoEvent(eventId);
    if (!event) return FAILED;
    event.callup_published_at = callup_published_at;
  } else {
    result = await patchEvent(eventId, { callup_published_at });
  }
  refresh(eventId);
  return result;
}

export async function setEventStatus(eventId: string, status: EventStatus): Promise<DayState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  if (!['scheduled', 'cancelled'].includes(status)) return FAILED;
  let result = OK;
  if (await isDemoActive()) {
    const event = await demoEvent(eventId);
    if (!event) return FAILED;
    event.status = status;
  } else {
    result = await patchEvent(eventId, { status });
  }
  refresh(eventId);
  return result;
}

export async function deleteEvent(eventId: string): Promise<DayState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  if (await isDemoActive()) {
    const day = await demoClubDay();
    day.events = day.events.filter((event) => event.id !== eventId);
  } else {
    const supabase = await createClient();
    const { data, error } = await supabase.from('synq_events').delete().eq('id', eventId).select('id');
    if (error || !data.length) return failed('borrar evento', error);
  }
  refresh();
  return OK;
}

export async function setLivePublic(eventId: string, live_public: boolean): Promise<DayState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  let result = OK;
  if (await isDemoActive()) {
    const event = await demoEvent(eventId);
    if (!event) return FAILED;
    event.live_public = live_public === true;
  } else {
    result = await patchEvent(eventId, { live_public: live_public === true });
  }
  refresh(eventId);
  return result;
}

/** Resultado puesto a mano, sin haber seguido el partido. Borra los tantos anotados. */
export async function saveResult(eventId: string, home: number, away: number): Promise<DayState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  if (![home, away].every((value) => Number.isInteger(value) && value >= 0 && value <= 999)) {
    return { ok: false, message: 'Revisa el resultado.' };
  }
  const values = { score_home: home, score_away: away, status: 'finished' as const, periods: [], scored_live: false };
  let result = OK;
  if (await isDemoActive()) {
    const event = await demoEvent(eventId);
    if (!event) return FAILED;
    Object.assign(event, values, { scores: [] });
  } else {
    const supabase = await createClient();
    const { error } = await supabase.from('synq_event_scores').delete().eq('event_id', eventId);
    if (error) return failed('resultado', error);
    result = await patchEvent(eventId, values);
  }
  refresh(eventId);
  return result;
}

export type ScoreCommand =
  | { type: 'add'; id: string; side: 'home' | 'away'; points: number; period: number }
  | { type: 'undo'; id: string }
  | { type: 'period'; period: number; status: 'live' | 'finished' };

/**
 * Una orden del marcador. Todas se pueden repetir sin efecto: el móvil las reenvía cuando
 * recupera la cobertura sin saber si la anterior llegó.
 */
export async function sendScore(eventId: string, command: ScoreCommand): Promise<DayState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  const validPeriod = (period: number) => Number.isInteger(period) && period >= 1 && period <= 20;

  if (command.type === 'add') {
    const { id, side, points, period } = command;
    if (!['home', 'away'].includes(side) || ![1, 2, 3].includes(points) || !validPeriod(period)) return FAILED;
    if (await isDemoActive()) {
      const event = await demoEvent(eventId);
      if (!event) return FAILED;
      if (!event.scores.some((row) => row.id === id)) event.scores.push({ id, side, points, period });
      recomputeDemoScore(event);
      return OK;
    }
    const supabase = await createClient();
    const { error } = await supabase
      .from('synq_event_scores')
      .upsert({ id, event_id: eventId, side, points, period }, { onConflict: 'id', ignoreDuplicates: true });
    return error ? failed('tanto', error) : OK;
  }

  if (command.type === 'undo') {
    if (await isDemoActive()) {
      const event = await demoEvent(eventId);
      if (!event) return FAILED;
      event.scores = event.scores.filter((row) => row.id !== command.id);
      recomputeDemoScore(event);
      return OK;
    }
    const supabase = await createClient();
    const { error } = await supabase.from('synq_event_scores').delete().eq('id', command.id).eq('event_id', eventId);
    return error ? failed('deshacer', error) : OK;
  }

  if (!validPeriod(command.period) || !['live', 'finished'].includes(command.status)) return FAILED;
  const patch = { current_period: command.period, status: command.status, scored_live: true };
  if (await isDemoActive()) {
    const event = await demoEvent(eventId);
    if (!event) return FAILED;
    Object.assign(event, patch);
    recomputeDemoScore(event);
    refresh(eventId);
    return OK;
  }
  const result = await patchEvent(eventId, patch);
  refresh(eventId);
  return result;
}

const RESPONSE_ERRORS: Record<string, string> = {
  closed: 'Ya no se puede responder: ha empezado o se ha cancelado.',
  not_called: 'Todavía no hay convocatoria publicada.',
  forbidden: 'No puedes responder por este jugador.',
};

export async function respondEvent(
  eventId: string,
  playerId: string,
  response: EventResponse,
  note: string
): Promise<DayState> {
  if (!['yes', 'no'].includes(response)) return FAILED;
  if (await isDemoActive()) {
    const event = await demoEvent(eventId);
    if (!event || playerId !== 'demo-pl-ale-1') return FAILED;
    Object.assign(demoEventPlayer(event, playerId), { response, response_note: note.trim().slice(0, 200) || null });
  } else {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('synq_respond_event', {
      p_event: eventId,
      p_player: playerId,
      p_response: response,
      p_note: note.slice(0, 200),
    });
    if (error) return failed('respuesta', error);
    if (data !== 'ok') return { ok: false, message: RESPONSE_ERRORS[String(data)] ?? FAILED.message };
  }
  refresh(eventId);
  return OK;
}

export async function createAnnouncement(_prev: DayState, form: FormData): Promise<DayState> {
  const clubId = await requireClubId();
  if (!clubId) return UNAUTHORIZED;
  const title = text(form, 'title', 120);
  const body = text(form, 'body', 2000);
  const team_id = String(form.get('teamId') ?? '') || null;
  if (!title || !body) return { ok: false, message: 'Escribe el título y el mensaje.' };

  if (await isDemoActive()) {
    const team = DEMO_DAY_TEAMS.find((item) => item.id === team_id);
    (await demoClubDay()).announcements.push({
      id: crypto.randomUUID(), team_id, team_name: team?.name ?? null, title, body, created_at: new Date().toISOString(),
    });
  } else {
    const supabase = await createClient();
    const { error } = await supabase.from('synq_announcements').insert({ club_id: clubId, team_id, title, body });
    if (error?.code === '42501') return { ok: false, message: 'Solo puedes avisar a tus equipos. Elige uno.' };
    if (error) return failed('aviso', error);
  }
  revalidatePath('/portal/avisos');
  revalidatePath('/familias');
  return { ok: true, message: 'Aviso publicado.' };
}

export async function deleteAnnouncement(id: string): Promise<DayState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  if (await isDemoActive()) {
    const day = await demoClubDay();
    day.announcements = day.announcements.filter((item) => item.id !== id);
  } else {
    const supabase = await createClient();
    const { data, error } = await supabase.from('synq_announcements').delete().eq('id', id).select('id');
    if (error || !data.length) return failed('borrar aviso', error);
  }
  revalidatePath('/portal/avisos');
  revalidatePath('/familias');
  return OK;
}

export async function saveTimeZone(_prev: DayState, form: FormData): Promise<DayState> {
  const clubId = await requireClubId();
  if (!clubId) return UNAUTHORIZED;
  const timezone = String(form.get('timezone') ?? '');
  if (!CLUB_TIME_ZONES.some((zone) => zone.value === timezone)) return FAILED;
  if (await isDemoActive()) return { ok: true, message: 'En la demo no se guarda.' };
  const supabase = await createClient();
  const { data, error } = await supabase.from('synq_clubs').update({ timezone }).eq('id', clubId).select('id');
  if (error || !data.length) return failed('zona horaria', error);
  revalidatePath('/portal', 'layout');
  return { ok: true, message: 'Guardado. Los eventos ya creados mantienen su hora real.' };
}
