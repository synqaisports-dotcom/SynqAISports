'use server';

import { revalidatePath } from 'next/cache';
import { billingMonth, loadClubUsage, usageForMonth } from '@/lib/club-billing';
import { getAdminMode } from '@/lib/platform-admin';
import { createServiceClient } from '@/lib/supabase/service';

export type BillingState = { ok: boolean; message: string };

export async function closeMonth(_prev: BillingState, form: FormData): Promise<BillingState> {
  const mode = await getAdminMode();
  if (!mode) return { ok: false, message: 'Sin permiso.' };
  const month = String(form.get('month') ?? '');
  if (month !== billingMonth() && month !== billingMonth(-1)) return { ok: false, message: 'Ese mes ya no se puede cerrar.' };
  if (mode === 'demo') return { ok: true, message: 'En la demo no se guarda nada.' };

  const service = createServiceClient();
  if (!service) return { ok: false, message: 'Falta la clave de servicio de Supabase.' };
  try {
    const rows = usageForMonth(await loadClubUsage(), month).map(({ name: _name, ...row }) => ({ ...row, month }));
    // Un mes cerrado puede estar ya facturado, así que nunca se reescribe.
    const { error } = await service
      .from('synq_monthly_usage')
      .upsert(rows, { onConflict: 'club_id,month', ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error('closeMonth', error);
    return { ok: false, message: 'No se ha podido cerrar el mes.' };
  }
  revalidatePath('/admin/facturacion');
  return { ok: true, message: 'Mes cerrado.' };
}
