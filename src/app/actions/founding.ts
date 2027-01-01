'use server';

import { revalidatePath } from 'next/cache';
import {
  addDemoFoundingLead,
  listDemoFoundingLeads,
  updateDemoFoundingLead,
  type FoundingLead,
} from '@/lib/demo-founding-store';
import {
  foundingInviteCode,
  foundingSlug,
  foundingUntilFrom,
  takenCodes,
  takenSlugs,
} from '@/lib/founding-leads';
import { getAdminMode } from '@/lib/platform-admin';
import { grantStaffAccess } from '@/lib/staff-invite';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export type FoundingFormState = {
  ok: boolean;
  message: string;
};

function readLeadInput(formData: FormData) {
  const clubName = String(formData.get('clubName') ?? '').trim();
  const contactName = String(formData.get('contactName') ?? '').trim();
  const contactEmail = String(formData.get('contactEmail') ?? '').trim();
  const countryCode = String(formData.get('countryCode') ?? 'ES')
    .trim()
    .toUpperCase()
    .slice(0, 2);
  const playersCount = parseInt(String(formData.get('playersCount') ?? '0'), 10);
  const sitesCount = parseInt(String(formData.get('sitesCount') ?? '1'), 10);
  const message = String(formData.get('message') ?? '').trim();
  return { clubName, contactName, contactEmail, countryCode, playersCount, sitesCount, message };
}

export async function submitFoundingLead(
  _prev: FoundingFormState,
  formData: FormData
): Promise<FoundingFormState> {
  const input = readLeadInput(formData);
  if (!input.clubName || !input.contactName || !input.contactEmail.includes('@') || input.playersCount < 1) {
    return { ok: false, message: 'validation' };
  }

  const lead: FoundingLead = {
    id: crypto.randomUUID(),
    club_name: input.clubName,
    contact_name: input.contactName,
    contact_email: input.contactEmail,
    country_code: input.countryCode || 'ES',
    players_count: input.playersCount,
    sites_count: Number.isFinite(input.sitesCount) && input.sitesCount > 0 ? input.sitesCount : 1,
    message: input.message || null,
    status: 'pending',
    created_at: new Date().toISOString(),
    invite_code: null,
    club_slug: null,
    founding_until: null,
  };

  // Los datos de contacto reales solo van a la base de datos: la bandeja de la demo es pública.
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { error } = await supabase.from('synq_founding_leads').insert({
      id: lead.id,
      club_name: lead.club_name,
      contact_name: lead.contact_name,
      contact_email: lead.contact_email,
      country_code: lead.country_code,
      players_count: lead.players_count,
      sites_count: lead.sites_count,
      message: lead.message,
    });
    if (error) {
      console.error('founding lead insert', error);
      return { ok: false, message: 'error' };
    }
  } else {
    addDemoFoundingLead(lead);
  }

  revalidatePath('/');
  revalidatePath('/admin');
  return { ok: true, message: 'success' };
}

export async function listFoundingLeads(): Promise<FoundingLead[]> {
  const mode = await getAdminMode();
  if (mode === 'demo') return listDemoFoundingLeads();
  const service = createServiceClient();
  if (mode !== 'platform' || !service) return [];

  const { data, error } = await service
    .from('synq_founding_leads')
    .select(
      'id, club_name, contact_name, contact_email, country_code, players_count, sites_count, message, status, created_at, synq_clubs(slug, invite_code, founding_until)'
    )
    .order('created_at', { ascending: false });
  if (error) {
    console.error('listFoundingLeads', error);
    return [];
  }
  return (data ?? []).map((row) => {
    const { synq_clubs, ...lead } = row;
    const club = Array.isArray(synq_clubs) ? synq_clubs[0] : synq_clubs;
    return {
      ...lead,
      invite_code: club?.invite_code ?? null,
      club_slug: club?.slug ?? null,
      founding_until: club?.founding_until ?? null,
    } as FoundingLead;
  });
}

export async function reviewFoundingLead(
  _prev: FoundingFormState,
  formData: FormData
): Promise<FoundingFormState> {
  const mode = await getAdminMode();
  if (!mode) return { ok: false, message: 'Sin permiso.' };

  const id = String(formData.get('id') ?? '').trim();
  const rejected = formData.get('decision') === 'rejected';
  const leads = await listFoundingLeads();
  const lead = leads.find((item) => item.id === id);
  if (!lead || lead.status !== 'pending') return { ok: false, message: 'Esta solicitud ya está resuelta.' };

  const inviteCode = foundingInviteCode(takenCodes(leads, id));
  const slug = foundingSlug(lead.club_name, takenSlugs(leads, id));
  const foundingUntil = foundingUntilFrom();

  if (mode === 'demo') {
    updateDemoFoundingLead(
      id,
      rejected
        ? { status: 'rejected' }
        : { status: 'approved', invite_code: inviteCode, club_slug: slug, founding_until: foundingUntil }
    );
    revalidatePath('/admin');
    return { ok: true, message: rejected ? 'Solicitud rechazada.' : 'Club de ejemplo aprobado.' };
  }

  const service = createServiceClient();
  if (!service) return { ok: false, message: 'Falta la clave de servicio.' };

  if (rejected) {
    const { error } = await service.from('synq_founding_leads').update({ status: 'rejected' }).eq('id', id);
    revalidatePath('/admin');
    return error ? { ok: false, message: 'No se pudo guardar.' } : { ok: true, message: 'Solicitud rechazada.' };
  }

  const { data: club, error } = await service
    .from('synq_clubs')
    .insert({
      name: lead.club_name,
      slug,
      players_count: lead.players_count,
      country_code: lead.country_code,
      email: lead.contact_email,
      is_founding: true,
      founding_until: foundingUntil,
      invite_code: inviteCode,
    })
    .select('id')
    .single();
  if (error || !club) {
    console.error('founding club insert', error);
    return { ok: false, message: 'No se pudo crear el club.' };
  }

  const { data: person } = await service
    .from('synq_club_people')
    .insert({
      club_id: club.id,
      full_name: lead.contact_name,
      email: lead.contact_email,
      person_kind: 'institutional',
      institutional_role: 'Administración',
      access_profile: 'admin',
    })
    .select('id')
    .single();

  await service.from('synq_founding_leads').update({ status: 'approved', club_id: club.id }).eq('id', id);
  const access = await grantStaffAccess(service, {
    clubId: club.id,
    email: lead.contact_email,
    role: 'admin',
    personId: person?.id,
  });
  revalidatePath('/admin');
  return access.ok
    ? { ok: true, message: `Club creado. Acceso enviado a ${lead.contact_email}.` }
    : { ok: false, message: 'Club creado, pero no se pudo enviar el acceso. Revisa el email del contacto.' };
}
