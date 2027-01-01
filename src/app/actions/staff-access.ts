'use server';

import { requireClubId } from '@/lib/auth-staff';
import { isDemoActive } from '@/lib/demo';
import { grantStaffAccess } from '@/lib/staff-invite';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { revalidatePath } from 'next/cache';

const ROLES = new Set([
  'president',
  'sport_director',
  'methodology',
  'coordinator',
  'treasurer',
  'coach',
  'delegate',
  'physio',
  'admin',
]);

const MESSAGES: Record<string, string> = {
  invite_error: 'No se pudo enviar la invitación. Revisa el email e inténtalo de nuevo.',
  other_club: 'Ese email ya gestiona otro club. Usa un email distinto.',
  error: 'No se pudo guardar. Inténtalo de nuevo.',
};

export type StaffAccessState = { ok: boolean; message: string };
export type StaffAccessRow = {
  person_id: string;
  full_name: string;
  email: string | null;
  sport_role: string | null;
  access_profile: string | null;
  role: string | null;
};

async function canManageAccess(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase.from('synq_staff').select('role').eq('user_id', user.id).limit(1).maybeSingle();
  return data?.role === 'admin' || data?.role === 'president';
}

export async function loadStaffAccess(clubId: string): Promise<StaffAccessRow[]> {
  if (await isDemoActive()) {
    const { DEMO_CLUB_PEOPLE } = await import('@/lib/club-people');
    return DEMO_CLUB_PEOPLE.map((person) => ({
      person_id: person.id,
      full_name: person.full_name,
      email: person.email,
      sport_role: person.sport_role ?? person.institutional_role,
      access_profile: person.access_profile,
      role: person.email ? person.access_profile : null,
    }));
  }

  if (!(await canManageAccess())) return [];
  const supabase = await createClient();
  const [{ data: people }, { data: staff }] = await Promise.all([
    supabase
      .from('synq_club_people')
      .select('id, full_name, email, sport_role, institutional_role, access_profile')
      .eq('club_id', clubId)
      .order('full_name'),
    supabase.from('synq_staff').select('person_id, role').eq('club_id', clubId),
  ]);
  const roles = new Map((staff ?? []).map((row) => [row.person_id, row.role as string]));
  return (people ?? []).map((person) => ({
    person_id: person.id,
    full_name: person.full_name,
    email: person.email,
    sport_role: person.sport_role ?? person.institutional_role,
    access_profile: person.access_profile,
    role: roles.get(person.id) ?? null,
  }));
}

export async function inviteStaffPerson(
  _prev: StaffAccessState,
  formData: FormData
): Promise<StaffAccessState> {
  const personId = String(formData.get('personId') ?? '');
  const role = String(formData.get('role') ?? '');
  if (!personId || !ROLES.has(role)) return { ok: false, message: 'Elige un perfil.' };
  if (await isDemoActive()) return { ok: true, message: 'Invitación de ejemplo: en la demo no se envían correos.' };

  const clubId = await requireClubId();
  const service = createServiceClient();
  if (!clubId || !(await canManageAccess())) return { ok: false, message: 'Solo administración o presidencia pueden dar acceso.' };
  if (!service) return { ok: false, message: 'Falta la clave de servicio en el servidor.' };

  const supabase = await createClient();
  const { data: person } = await supabase
    .from('synq_club_people')
    .select('id, email')
    .eq('id', personId)
    .eq('club_id', clubId)
    .maybeSingle();
  if (!person?.email) return { ok: false, message: 'Esta persona no tiene email en su ficha.' };

  const result = await grantStaffAccess(service, { clubId, email: person.email, role, personId });
  if (!result.ok) return { ok: false, message: MESSAGES[result.message] ?? MESSAGES.error };
  revalidatePath('/portal/config');
  return {
    ok: true,
    message: result.invited
      ? `Invitación enviada a ${person.email}.`
      : 'Acceso activado. Ya tenía cuenta: entra con su contraseña de siempre o pide una nueva en el acceso.',
  };
}

export async function revokeStaffPerson(
  _prev: StaffAccessState,
  formData: FormData
): Promise<StaffAccessState> {
  const personId = String(formData.get('personId') ?? '');
  if (await isDemoActive()) return { ok: true, message: 'En la demo los accesos no cambian.' };
  const clubId = await requireClubId();
  if (!clubId || !personId) return { ok: false, message: MESSAGES.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('synq_staff')
    .delete()
    .eq('club_id', clubId)
    .eq('person_id', personId)
    .select('id');
  if (error || !data?.length) return { ok: false, message: 'No se pudo retirar el acceso.' };
  revalidatePath('/portal/config');
  return { ok: true, message: 'Acceso retirado.' };
}
