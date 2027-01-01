import 'server-only';

import { headers } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';

async function siteOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '');
  if (configured) return configured;
  const list = await headers();
  return `${list.get('x-forwarded-proto') ?? 'http'}://${list.get('host')}`;
}

/**
 * Da acceso al portal a una persona del club. Quien llama ya ha comprobado el permiso:
 * aquí se usa la clave de servicio, que no pasa por las políticas de la base de datos.
 */
export async function grantStaffAccess(
  service: SupabaseClient,
  input: { clubId: string; email: string; role: string; personId?: string | null }
): Promise<{ ok: true; invited: boolean } | { ok: false; message: string }> {
  const email = input.email.trim().toLowerCase();
  const { data, error } = await service.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${await siteOrigin()}/cuenta/clave`,
  });

  let userId = data?.user?.id;
  const invited = Boolean(userId);
  if (!userId) {
    if (error?.code !== 'email_exists') {
      console.error('grantStaffAccess invite', error);
      return { ok: false, message: 'invite_error' };
    }
    // Ya tiene cuenta, por ejemplo como familia. generateLink la localiza sin enviar nada.
    const existing = await service.auth.admin.generateLink({ type: 'magiclink', email });
    userId = existing.data?.user?.id;
    if (!userId) return { ok: false, message: 'invite_error' };
  }

  const { data: other } = await service
    .from('synq_staff')
    .select('club_id')
    .eq('user_id', userId)
    .neq('club_id', input.clubId)
    .limit(1)
    .maybeSingle();
  if (other) return { ok: false, message: 'other_club' };

  const { error: staffError } = await service
    .from('synq_staff')
    .upsert(
      { club_id: input.clubId, user_id: userId, role: input.role, person_id: input.personId ?? null },
      { onConflict: 'club_id,user_id' }
    );
  if (staffError) {
    console.error('grantStaffAccess staff', staffError);
    return { ok: false, message: 'error' };
  }

  if (input.personId) {
    await service
      .from('synq_club_people')
      .update({ user_id: userId })
      .eq('id', input.personId)
      .eq('club_id', input.clubId);
  }
  return { ok: true, invited };
}
