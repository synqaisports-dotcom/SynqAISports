import type { ClubPracticedSport } from '@/lib/club-practiced-sports';

export type RegistrationForm = {
  token: string;
  title: string;
  intro: string | null;
  payment_instructions: string | null;
  privacy_text: string | null;
  open: boolean;
};

export type ClubRegistration = {
  id: string;
  first_name: string;
  last_name: string;
  birth_date: string;
  sport: ClubPracticedSport;
  is_minor: boolean;
  contact_first_name: string;
  contact_last_name: string;
  contact_email: string;
  contact_phone: string;
  notes: string | null;
  image_consent: boolean;
  status: 'new' | 'accepted';
  created_at: string;
};

export type PublicRegistrationForm = {
  club_name: string;
  club_logo_url: string | null;
  sports: ClubPracticedSport[];
  title: string;
  intro: string | null;
  payment_instructions: string | null;
  privacy_text: string;
};

export const MIN_PRIVACY_LENGTH = 40;

export function ageOn(birthDate: string, today: string): number {
  const age = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? age - 1 : age;
}
