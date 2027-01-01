import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AnnouncementsPanel } from '@/components/dia/AnnouncementsPanel';
import { PageContainer } from '@/components/portal/PageContainer';
import { getStaffRole, requireClubId } from '@/lib/auth-staff';
import { loadClubAnnouncements, loadManagedTeams, loadTimeZone } from '@/lib/club-day-data';
import { canManageCantera } from '@/lib/staff-roles';

export const metadata: Metadata = { title: 'Avisos · SynqAI' };

export default async function AnnouncementsPage() {
  const clubId = await requireClubId();
  if (!clubId) redirect('/login');
  const [role, items, teams, timeZone] = await Promise.all([
    getStaffRole(),
    loadClubAnnouncements(clubId),
    loadManagedTeams(),
    loadTimeZone(clubId),
  ]);
  return (
    <PageContainer>
      <AnnouncementsPanel items={items} teams={teams} canNotifyClub={canManageCantera(role)} timeZone={timeZone} />
    </PageContainer>
  );
}
