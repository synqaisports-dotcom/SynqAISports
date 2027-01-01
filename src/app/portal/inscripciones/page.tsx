import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DayEmpty } from '@/components/dia/fields';
import { RegistrationDesk } from '@/components/dia/RegistrationDesk';
import { PageContainer } from '@/components/portal/PageContainer';
import { loadManagedTeams, loadRegistrationDesk } from '@/lib/club-day-data';
import { getStaffContext } from '@/lib/portal';
import { canManageCantera } from '@/lib/staff-roles';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Inscripciones · SynqAI' };

export default async function RegistrationsPage() {
  const ctx = await getStaffContext(await createClient());
  if (!ctx) redirect('/login');
  if (!canManageCantera(ctx.role)) {
    return <PageContainer><DayEmpty>Las inscripciones las gestiona la dirección o la coordinación del club.</DayEmpty></PageContainer>;
  }
  const [desk, teams, requestHeaders] = await Promise.all([loadRegistrationDesk(ctx.club.id), loadManagedTeams(), headers()]);
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host');
  const protocol = requestHeaders.get('x-forwarded-proto') ?? 'http';
  return (
    <PageContainer>
      <RegistrationDesk
        form={desk.form} registrations={desk.registrations} teams={teams} inviteCode={ctx.club.invite_code}
        origin={process.env.NEXT_PUBLIC_SITE_URL ?? `${protocol}://${host}`}
      />
    </PageContainer>
  );
}
