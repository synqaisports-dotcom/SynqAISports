import { loadStaffAccess } from '@/app/actions/staff-access';
import { PageContainer } from '@/components/portal/PageContainer';
import { InviteCodePanel } from '@/components/portal/InviteCodePanel';
import { StaffAccessPanel } from '@/components/portal/StaffAccessPanel';
import { TimeZoneForm } from '@/components/dia/TimeZoneForm';
import { loadTimeZone } from '@/lib/club-day-data';
import { clubPrice, countActivePlayers } from '@/lib/portal';
import { createClient } from '@/lib/supabase/server';
import { getStaffContext } from '@/lib/portal';
import { redirect } from 'next/navigation';

export default async function PortalConfigPage() {
  const supabase = await createClient();
  const ctx = await getStaffContext(supabase);
  if (!ctx) redirect('/login');
  const canManageAccess = ctx.role === 'admin' || ctx.role === 'president';
  const [timeZone, activePlayers] = await Promise.all([
    loadTimeZone(ctx.club.id),
    countActivePlayers(supabase, ctx.club.id),
  ]);
  const price = clubPrice(ctx.club);
  const access = canManageAccess ? await loadStaffAccess(ctx.club.id) : [];

  return (
    <PageContainer>
      <h1 className="font-serif-display text-3xl text-white">Configuración</h1>
      <p className="mt-2 text-synq-muted">
        Código de vinculación para apps de entrenadores, familias y signage.
      </p>
      <div className="mt-8 max-w-2xl">
        <InviteCodePanel
          clubId={ctx.club.id}
          clubName={ctx.club.name}
          inviteCode={ctx.club.invite_code}
        />
      </div>

      {canManageAccess ? <StaffAccessPanel rows={access} /> : null}
      {canManageAccess ? <TimeZoneForm value={timeZone} /> : null}

      <div className="mt-10 rounded-2xl border border-white/5 bg-synq-slate/30 p-5 text-sm text-synq-muted">
        <p className="font-medium text-white">Lo que paga el club a SynqAI</p>
        <p className="mt-2">
          <strong className="text-white">{price.rate}</strong> por jugador activo y mes{price.cap ? `, con un máximo de ${price.cap} al mes` : ''}. Hoy
          tienes <strong className="text-white">{activePlayers}</strong> activos.
        </p>
        <p className="mt-2">
          El club cobra y factura a las familias por su cuenta. SynqAI no interviene, no ve esos cobros y no se queda
          comisión.
        </p>
      </div>
    </PageContainer>
  );
}
