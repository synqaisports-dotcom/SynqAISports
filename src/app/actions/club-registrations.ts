'use server';

import { revalidatePath } from 'next/cache';
import { createPlayerFromRegistration } from '@/lib/registration-player';
import { requireClubId } from '@/lib/auth-staff';
import { loadManagedTeams, loadPublicRegistrationForm } from '@/lib/club-day-data';
import { ageOn, MIN_PRIVACY_LENGTH } from '@/lib/club-registrations';
import type { ClubPracticedSport } from '@/lib/club-practiced-sports';
import { isDemoActive } from '@/lib/demo';
import { demoClubDay } from '@/lib/demo-club-day';
import { isValidEmail, isValidPhone } from '@/lib/player-guardians';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export type RegistrationState = { ok: boolean; message: string };

const UNAUTHORIZED: RegistrationState = { ok: false, message: 'Tu sesión ha caducado. Vuelve a entrar.' };
const FAILED: RegistrationState = { ok: false, message: 'No se ha podido guardar. Inténtalo de nuevo.' };
/** Por club y hora: margen de sobra para una campaña y freno para un envío automático. */
const MAX_PER_HOUR = 120;

const text = (form: FormData, name: string, max: number) => String(form.get(name) ?? '').trim().slice(0, max);

export async function saveRegistrationForm(_prev: RegistrationState, form: FormData): Promise<RegistrationState> {
  const clubId = await requireClubId();
  if (!clubId) return UNAUTHORIZED;
  const values = {
    title: text(form, 'title', 120),
    intro: text(form, 'intro', 2000) || null,
    payment_instructions: text(form, 'paymentInstructions', 2000) || null,
    privacy_text: text(form, 'privacyText', 6000) || null,
    open: form.get('open') === 'on',
  };
  if (!values.title) return { ok: false, message: 'Escribe un título.' };
  if (values.open && (values.privacy_text?.length ?? 0) < MIN_PRIVACY_LENGTH) {
    return { ok: false, message: 'Para abrir la inscripción hace falta el texto de privacidad del club.' };
  }
  if (await isDemoActive()) {
    Object.assign((await demoClubDay()).form, values);
  } else {
    const supabase = await createClient();
    const { error } = await supabase
      .from('synq_registration_forms')
      .upsert({ club_id: clubId, ...values, updated_at: new Date().toISOString() });
    if (error) {
      console.error('saveRegistrationForm', error);
      return FAILED;
    }
  }
  revalidatePath('/portal/inscripciones');
  return { ok: true, message: values.open ? 'Guardado. La inscripción está abierta.' : 'Guardado. La inscripción está cerrada.' };
}

export async function submitRegistration(
  token: string,
  _prev: RegistrationState,
  form: FormData
): Promise<RegistrationState> {
  const target = await loadPublicRegistrationForm(token);
  if (!target) return { ok: false, message: 'La inscripción está cerrada.' };
  // Campo oculto: solo lo rellena un programa. Se responde igual para no darle pistas.
  if (text(form, 'website', 50)) return { ok: true, message: '' };

  const birth_date = text(form, 'birthDate', 10);
  const today = new Date().toISOString().slice(0, 10);
  const age = /^\d{4}-\d{2}-\d{2}$/.test(birth_date) && !Number.isNaN(Date.parse(birth_date)) ? ageOn(birth_date, today) : -1;
  if (age < 2 || age > 99) return { ok: false, message: 'Revisa la fecha de nacimiento.' };

  const sport = text(form, 'sport', 20) as ClubPracticedSport;
  const first_name = text(form, 'firstName', 60);
  const last_name = text(form, 'lastName', 80);
  const is_minor = age < 18;
  const values = {
    first_name,
    last_name,
    birth_date,
    sport,
    is_minor,
    contact_first_name: is_minor ? text(form, 'contactFirstName', 60) : first_name,
    contact_last_name: is_minor ? text(form, 'contactLastName', 80) : last_name,
    contact_email: text(form, 'contactEmail', 160).toLowerCase(),
    contact_phone: text(form, 'contactPhone', 30),
    notes: text(form, 'notes', 500) || null,
    image_consent: form.get('imageConsent') === 'on',
  };
  if (!target.sports.includes(sport) || !first_name || !last_name) return { ok: false, message: 'Faltan datos del jugador.' };
  if (!values.contact_first_name || !values.contact_last_name) {
    return { ok: false, message: 'Faltan el nombre y los apellidos del padre, madre o tutor.' };
  }
  if (!isValidEmail(values.contact_email)) return { ok: false, message: 'Revisa el email.' };
  if (!isValidPhone(values.contact_phone)) return { ok: false, message: 'Revisa el teléfono.' };
  if (form.get('privacy') !== 'on') return { ok: false, message: 'Tienes que aceptar la política de privacidad del club.' };

  if (token === 'demo') {
    (await demoClubDay()).registrations.unshift({
      ...values, id: crypto.randomUUID(), status: 'new', created_at: new Date().toISOString(),
    });
    return { ok: true, message: '' };
  }

  const service = createServiceClient();
  if (!service) return FAILED;
  const { count } = await service
    .from('synq_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('club_id', target.club_id)
    .gte('created_at', new Date(Date.now() - 3_600_000).toISOString());
  if ((count ?? 0) >= MAX_PER_HOUR) return { ok: false, message: 'Hay muchas solicitudes ahora. Prueba en un rato.' };

  const { error } = await service
    .from('synq_registrations')
    .insert({ ...values, club_id: target.club_id, privacy_text: target.privacy_text });
  if (error) {
    console.error('submitRegistration', error);
    return FAILED;
  }
  return { ok: true, message: '' };
}

export async function acceptRegistration(_prev: RegistrationState, form: FormData): Promise<RegistrationState> {
  const clubId = await requireClubId();
  if (!clubId) return UNAUTHORIZED;
  const id = String(form.get('id') ?? '');
  const team = (await loadManagedTeams()).find((item) => item.id === form.get('teamId'));
  if (!team) return { ok: false, message: 'Elige el equipo.' };

  if (await isDemoActive()) {
    const row = (await demoClubDay()).registrations.find((item) => item.id === id);
    if (!row) return FAILED;
    row.status = 'accepted';
  } else {
    const error = await createPlayerFromRegistration(await createClient(), clubId, id, team);
    if (error) return { ok: false, message: error };
  }
  revalidatePath('/portal/inscripciones');
  revalidatePath('/portal/cantera/jugadores');
  return { ok: true, message: `Alta en ${team.name}.` };
}

/** Borra la solicitud: no hay motivo para conservar los datos de quien no entra. */
export async function rejectRegistration(id: string): Promise<RegistrationState> {
  if (!(await requireClubId())) return UNAUTHORIZED;
  if (await isDemoActive()) {
    const day = await demoClubDay();
    day.registrations = day.registrations.filter((item) => item.id !== id);
  } else {
    const supabase = await createClient();
    const { data, error } = await supabase.from('synq_registrations').delete().eq('id', id).select('id');
    if (error || !data.length) {
      console.error('rejectRegistration', error);
      return FAILED;
    }
  }
  revalidatePath('/portal/inscripciones');
  return { ok: true, message: 'Solicitud borrada.' };
}
