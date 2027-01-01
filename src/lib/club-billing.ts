import 'server-only';

import { clubDate } from '@/lib/club-time';
import { createServiceClient } from '@/lib/supabase/service';
import { getAdminMode, type AdminMode } from '@/lib/platform-admin';

/** Lo que SynqAI factura a cada club. Los cobros del club a las familias quedan fuera de la plataforma. */
export type UsageRow = {
  club_id: string;
  name: string;
  active_players: number;
  rate_eur: number;
  cap_eur: number | null;
  amount_eur: number;
  free: boolean;
};

export type ClosedMonth = { month: string; rows: UsageRow[] };

export type BillingData = { mode: AdminMode; current: UsageRow[]; closed: ClosedMonth[] };

type ClubUsage = {
  club_id: string;
  name: string;
  active_players: number;
  rate_eur: number;
  cap_eur: number | null;
  founding_until: string | null;
};

const DEMO_USAGE: ClubUsage[] = [
  { club_id: 'demo-a', name: 'Club Demo SynqAI', active_players: 80, rate_eur: 0.5, cap_eur: null, founding_until: '2099-12-31T00:00:00Z' },
  { club_id: 'demo-b', name: 'CB Ribera', active_players: 142, rate_eur: 0.5, cap_eur: 60, founding_until: null },
  { club_id: 'demo-c', name: 'Waterpolo Norte', active_players: 64, rate_eur: 0.5, cap_eur: null, founding_until: null },
];

/** Primer día del mes en Madrid, que es donde factura SynqAI. `offset` -1 es el mes anterior. */
export function billingMonth(offset = 0, now = new Date()): string {
  const [year, month] = clubDate(now, 'Europe/Madrid').split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10);
}

export function usageForMonth(clubs: ClubUsage[], month: string): UsageRow[] {
  return clubs.map((club) => {
    const free = Boolean(club.founding_until && club.founding_until.slice(0, 10) >= month);
    const cap = club.cap_eur === null ? null : Number(club.cap_eur);
    const cents = Math.round(Number(club.active_players) * Number(club.rate_eur) * 100);
    const due = free ? 0 : Math.min(cents, cap === null ? Infinity : Math.round(cap * 100));
    return {
      club_id: club.club_id,
      name: club.name,
      active_players: Number(club.active_players),
      rate_eur: Number(club.rate_eur),
      cap_eur: cap,
      amount_eur: due / 100,
      free,
    };
  });
}

export async function loadClubUsage(): Promise<ClubUsage[]> {
  const service = createServiceClient();
  if (!service) throw new Error('Falta la clave de servicio de Supabase.');
  const { data, error } = await service.rpc('synq_club_usage');
  if (error) throw new Error(error.message);
  return (data ?? []) as ClubUsage[];
}

export async function loadBilling(): Promise<BillingData | null> {
  const mode = await getAdminMode();
  if (!mode) return null;
  const month = billingMonth();
  if (mode === 'demo') {
    return {
      mode,
      current: usageForMonth(DEMO_USAGE, month),
      closed: [{ month: billingMonth(-1), rows: usageForMonth(DEMO_USAGE, billingMonth(-1)) }],
    };
  }

  const clubs = await loadClubUsage();
  const { data, error } = await createServiceClient()!
    .from('synq_monthly_usage')
    .select('club_id, month, active_players, rate_eur, cap_eur, amount_eur, free')
    .gte('month', billingMonth(-12))
    .order('month', { ascending: false });
  if (error) throw new Error(error.message);

  const names = new Map(clubs.map((club) => [club.club_id, club.name]));
  const closed = new Map<string, UsageRow[]>();
  for (const { month: rowMonth, ...row } of data ?? []) {
    const rows = closed.get(rowMonth) ?? [];
    rows.push({
      ...row,
      rate_eur: Number(row.rate_eur),
      cap_eur: row.cap_eur === null ? null : Number(row.cap_eur),
      amount_eur: Number(row.amount_eur),
      name: names.get(row.club_id) ?? row.club_id,
    });
    closed.set(rowMonth, rows);
  }
  return {
    mode,
    current: usageForMonth(clubs, month),
    closed: [...closed].map(([rowMonth, rows]) => ({
      month: rowMonth,
      rows: rows.sort((a, b) => a.name.localeCompare(b.name, 'es')),
    })),
  };
}
