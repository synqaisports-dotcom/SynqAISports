'use server';

import { requireClubId } from '@/lib/auth-staff';
import { isDemoActive } from '@/lib/demo';
import {
  DEMO_FAMILY_ACCOUNT,
  FAMILY_SELECT,
  type FamilyAccount,
} from '@/lib/family-accounts';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { revalidatePath } from 'next/cache';

export type FamilyAccountActionState = { ok: boolean; message?: string; accountId?: string };

export async function loadFamilyAccounts(clubId: string): Promise<FamilyAccount[]> {
  if (await isDemoActive()) {
    return [DEMO_FAMILY_ACCOUNT];
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('synq_family_accounts')
    .select(FAMILY_SELECT)
    .eq('club_id', clubId)
    .order('email');

  if (error) {
    console.error('loadFamilyAccounts', error);
    return [];
  }

  return (data ?? []) as FamilyAccount[];
}

export async function inviteTutorFromGuardian(input: {
  clubId: string;
  playerId: string;
  email: string;
  displayName: string;
}): Promise<FamilyAccountActionState> {
  const clubId = await requireClubId();
  if (!clubId || clubId !== input.clubId) return { ok: false, message: 'unauthorized' };

  const email = input.email.trim().toLowerCase();
  if (!email) return { ok: false, message: 'validation' };

  if (await isDemoActive()) {
    revalidatePath('/portal/cantera/jugadores');
    return { ok: true, accountId: DEMO_FAMILY_ACCOUNT.id, message: 'demo' };
  }

  const supabase = await createClient();

  const { data: existing } = await supabase
    .from('synq_family_accounts')
    .select('id')
    .eq('club_id', clubId)
    .eq('email', email)
    .maybeSingle();

  let accountId = existing?.id as string | undefined;

  if (!accountId) {
    const { data: created, error: createError } = await supabase
      .from('synq_family_accounts')
      .insert({
        club_id: clubId,
        email,
        display_name: input.displayName,
        account_type: 'tutor',
        status: 'invited',
      })
      .select('id')
      .single();

    if (createError || !created) {
      console.error('inviteTutorFromGuardian', createError);
      return { ok: false, message: 'error' };
    }
    accountId = created.id;
  }

  const { error: linkError } = await supabase.from('synq_family_player_links').upsert(
    {
      club_id: clubId,
      family_account_id: accountId,
      player_id: input.playerId,
      relationship: 'tutor',
      is_primary: true,
    },
    { onConflict: 'family_account_id,player_id' }
  );

  if (linkError) {
    console.error('inviteTutorFromGuardian link', linkError);
    return { ok: false, message: 'error' };
  }

  revalidatePath('/portal/cantera/jugadores');
  return { ok: true, accountId };
}

export async function inviteAdultPlayer(input: {
  clubId: string;
  playerId: string;
  email: string;
  displayName: string;
}): Promise<FamilyAccountActionState> {
  const clubId = await requireClubId();
  if (!clubId || clubId !== input.clubId) return { ok: false, message: 'unauthorized' };

  const email = input.email.trim().toLowerCase();
  if (!email) return { ok: false, message: 'validation' };

  if (await isDemoActive()) {
    return { ok: true, message: 'demo' };
  }

  const supabase = await createClient();

  const { data: created, error } = await supabase
    .from('synq_family_accounts')
    .insert({
      club_id: clubId,
      email,
      display_name: input.displayName,
      account_type: 'player',
      status: 'invited',
    })
    .select('id')
    .single();

  if (error || !created) {
    console.error('inviteAdultPlayer', error);
    return { ok: false, message: 'error' };
  }

  await supabase.from('synq_family_player_links').insert({
    club_id: clubId,
    family_account_id: created.id,
    player_id: input.playerId,
    relationship: 'self',
    is_primary: true,
  });

  revalidatePath('/portal/cantera/jugadores');
  return { ok: true, accountId: created.id };
}

export async function requestFamilyMagicLink(
  email: string,
  redirectTo: string
): Promise<{ ok: boolean; message?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return { ok: false, message: 'validation' };

  if (await isDemoActive()) {
    return { ok: true, message: 'demo' };
  }

  // Misma respuesta exista o no la cuenta: no se confirma qué familias están en un club.
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      emailRedirectTo: redirectTo,
    },
  });

  if (error) {
    console.error('requestFamilyMagicLink', error);
    return { ok: false, message: 'error' };
  }

  return { ok: true };
}

export async function joinClubWithInviteCode(input: {
  inviteCode: string;
  email: string;
  displayName?: string;
}): Promise<{ ok: boolean; message?: string }> {
  const email = input.email.trim().toLowerCase();
  const inviteCode = input.inviteCode.trim().toUpperCase();
  if (!email || !inviteCode) return { ok: false, message: 'validation' };

  if (await isDemoActive()) {
    if (inviteCode !== 'DEMO2026') return { ok: false, message: 'invalid_code' };
    return { ok: true, message: 'demo' };
  }

  const service = createServiceClient();
  if (!service) return { ok: false, message: 'error' };

  const { data, error } = await service.rpc('synq_join_club', {
    p_code: inviteCode,
    p_email: email,
    p_name: input.displayName ?? null,
  });
  if (error) {
    console.error('joinClubWithInviteCode', error);
    return { ok: false, message: 'error' };
  }
  return data === 'ok' ? { ok: true } : { ok: false, message: String(data) };
}
