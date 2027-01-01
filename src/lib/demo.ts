import { cookies } from 'next/headers';
import type { StaffContext } from '@/lib/portal';
import {
  DEMO_CLUB_ID,
  DEMO_COOKIE,
  getDemoClubIdFallback,
  isDemoCookieValue,
  isDemoModeEnv,
} from '@/lib/demo-constants';

export {
  DEMO_COOKIE,
  DEMO_ENTRY_PATH,
  DEMO_CLUB_ID,
  getDemoClubIdFallback,
  isDemoCookieValue,
  isDemoModeEnv,
  isDemoRequest,
} from '@/lib/demo-constants';

import { type ClubPracticedSport } from '@/lib/club-practiced-sports';

export async function isDemoActive(): Promise<boolean> {
  if (isDemoModeEnv()) return true;
  const cookieStore = await cookies();
  return isDemoCookieValue(cookieStore.get(DEMO_COOKIE)?.value);
}

export function staticDemoStaffContext(): StaffContext {
  return {
    club: {
      id: getDemoClubIdFallback(),
      name: 'Club Demo SynqAI',
      slug: 'club-demo-synqai',
      country_code: 'ES',
      address: 'Calle del Fútbol 1, Madrid',
      phone: '+34 600 000 000',
      email: 'demo@synqai.test',
      cover_url: null,
      logo_url: '/demo/club-demo-logo.svg',
      website_url: null,
      instagram_url: null,
      facebook_url: null,
      x_url: null,
      tiktok_url: null,
      youtube_url: null,
      organigrama_json: null,
      players_count: 80,
      family_fee_annual_eur: 12,
      synq_rate_per_user_eur: 0.5,
      synq_monthly_cap_eur: null,
      invite_code: 'DEMO2026',
      is_founding: true,
      founding_until: null,
      practiced_sports: ['football', 'futsal'] as ClubPracticedSport[],
    },
    role: 'admin',
  };
}

export async function loadDemoStaffContext(): Promise<StaffContext> {
  return staticDemoStaffContext();
}

export function isDemoMode(): boolean {
  return isDemoModeEnv();
}
