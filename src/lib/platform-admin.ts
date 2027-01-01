import 'server-only';

import { isDemoActive } from '@/lib/demo';
import { createSessionClient } from '@/lib/supabase/server';

export type AdminMode = 'platform' | 'demo';

/**
 * Mesa interna de SynqAI. `SYNQ_ADMIN_EMAILS` lista los emails con acceso, separados por comas.
 * La demo enseña la misma pantalla con datos inventados y nunca toca la base de datos.
 */
export async function getAdminMode(): Promise<AdminMode | null> {
  if (await isDemoActive()) return 'demo';

  const allowed = (process.env.SYNQ_ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return null;

  const supabase = await createSessionClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email || !user.email_confirmed_at) return null;
  return allowed.includes(user.email.toLowerCase()) ? 'platform' : null;
}
