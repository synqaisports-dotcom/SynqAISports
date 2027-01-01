import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import type { TeamOption } from '@/lib/club-events';
import { buildInitialPlayerHistory } from '@/lib/player-club-history';
import { membershipPayloadFromPlayer } from '@/lib/player-memberships';

const FAILED = 'No se ha podido dar de alta. Inténtalo de nuevo.';

/** Convierte una solicitud en jugador. Devuelve el error, o null si ha ido bien. */
export async function createPlayerFromRegistration(
  supabase: SupabaseClient,
  clubId: string,
  registrationId: string,
  team: TeamOption
): Promise<string | null> {
  // Reservarla primero evita crear dos jugadores si dos personas aceptan a la vez.
  const { data: row, error } = await supabase
    .from('synq_registrations')
    .update({ status: 'accepted' })
    .eq('id', registrationId)
    .eq('club_id', clubId)
    .eq('status', 'new')
    .select('first_name, last_name, birth_date, is_minor, contact_first_name, contact_last_name, contact_email, contact_phone')
    .maybeSingle();
  if (error) console.error('createPlayerFromRegistration', error);
  if (!row) return error ? FAILED : 'Esta solicitud ya estaba aceptada.';

  const { data: player, error: playerError } = await supabase
    .from('synq_players')
    .insert({
      club_id: clubId,
      team_id: team.id,
      first_name: row.first_name,
      last_name: row.last_name,
      display_name: `${row.first_name} ${row.last_name}`,
      birth_year: Number(String(row.birth_date).slice(0, 4)),
      active: true,
      is_minor: row.is_minor,
      contact_email: row.is_minor ? null : row.contact_email,
      guardians_json: row.is_minor
        ? [
            {
              first_name: row.contact_first_name,
              last_name: row.contact_last_name,
              email: row.contact_email,
              phone: row.contact_phone,
            },
          ]
        : null,
      player_history_json: buildInitialPlayerHistory(team.name),
    })
    .select('id')
    .single();
  if (playerError) {
    console.error('createPlayerFromRegistration', playerError);
    await supabase.from('synq_registrations').update({ status: 'new' }).eq('id', registrationId);
    return FAILED;
  }

  const [{ error: memberError }] = await Promise.all([
    supabase.from('synq_player_team_memberships').insert(
      membershipPayloadFromPlayer({
        clubId,
        playerId: player.id,
        teamId: team.id,
        sport: team.sport,
        jerseyNumber: null,
        position: null,
        isPrimary: true,
      })
    ),
    supabase.from('synq_registrations').update({ player_id: player.id }).eq('id', registrationId),
  ]);
  if (memberError) console.error('createPlayerFromRegistration', memberError);
  return null;
}
