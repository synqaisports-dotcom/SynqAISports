import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { EventDetailView } from '@/components/dia/EventDetailView';
import { PageContainer } from '@/components/portal/PageContainer';
import { requireClubId } from '@/lib/auth-staff';
import { loadEventDetail, loadManagedTeams, loadTimeZone } from '@/lib/club-day-data';

export const metadata: Metadata = { title: 'Evento · SynqAI' };

type Props = { params: Promise<{ id: string }> };

export default async function EventPage({ params }: Props) {
  const clubId = await requireClubId();
  if (!clubId) redirect('/login');
  const { id } = await params;
  const [detail, teams, timeZone] = await Promise.all([loadEventDetail(id), loadManagedTeams(), loadTimeZone(clubId)]);
  if (!detail) notFound();

  return (
    <PageContainer>
      <EventDetailView
        event={detail.event}
        roster={detail.roster}
        canManage={detail.canManage}
        teams={teams}
        timeZone={timeZone}
      />
    </PageContainer>
  );
}
