import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AgendaView } from '@/components/dia/AgendaView';
import { PageContainer } from '@/components/portal/PageContainer';
import { requireClubId } from '@/lib/auth-staff';
import { loadClubEvents, loadManagedTeams, loadTimeZone } from '@/lib/club-day-data';

export const metadata: Metadata = { title: 'Agenda · SynqAI' };

const DAY = 86_400_000;

type Props = { searchParams: Promise<{ equipo?: string; ver?: string }> };

export default async function AgendaPage({ searchParams }: Props) {
  const clubId = await requireClubId();
  if (!clubId) redirect('/login');
  const { equipo, ver } = await searchParams;
  const past = ver === 'pasado';

  const [teams, timeZone] = await Promise.all([loadManagedTeams(), loadTimeZone(clubId)]);
  const teamId = teams.find((team) => team.id === equipo)?.id ?? null;
  // Quien no lleva equipos (tesorería, metodología) ve la agenda entera sin poder cambiarla.
  const visible = teamId ? [teamId] : teams.length ? teams.map((team) => team.id) : null;
  const now = Date.now();
  const events = await loadClubEvents(
    clubId,
    visible,
    new Date(past ? now - 60 * DAY : now - 3 * 3_600_000).toISOString(),
    new Date(past ? now : now + 60 * DAY).toISOString()
  );

  return (
    <PageContainer>
      <AgendaView
        events={past ? events.filter((event) => event.ends_at < new Date(now).toISOString()).reverse() : events}
        teams={teams}
        timeZone={timeZone}
        teamId={teamId}
        past={past}
      />
    </PageContainer>
  );
}
