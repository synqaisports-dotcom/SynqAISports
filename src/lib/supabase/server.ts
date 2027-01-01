import { createServerClient } from '@supabase/ssr';
import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { isDemoActive } from '@/lib/demo';

function createAnonServerClient(cookieStore: Awaited<ReturnType<typeof cookies>>) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Server Component — ignore if cookies are read-only
        }
      },
    },
  });
}

/** Responde vacío a las lecturas y rechaza las escrituras. */
const demoFetch: typeof fetch = async (_input, init) => {
  const method = init?.method ?? 'GET';
  const headers = { 'content-type': 'application/json' };
  if (method !== 'GET' && method !== 'HEAD') {
    return new Response(JSON.stringify({ code: 'demo', message: 'La demo no guarda datos' }), { status: 403, headers });
  }
  if (new Headers(init?.headers).get('accept')?.includes('vnd.pgrst.object')) {
    return new Response(JSON.stringify({ code: 'PGRST116', message: 'Sin filas' }), { status: 406, headers });
  }
  return new Response(method === 'HEAD' ? null : '[]', {
    status: 200,
    headers: { ...headers, 'content-range': '*/0' },
  });
};

/**
 * Cliente de la demo: no llega a la base de datos. Cualquiera puede activar la demo con una
 * cookie, así que solo debe ver datos de ejemplo.
 */
function createDemoClient(): SupabaseClient {
  return createSupabaseClient('https://demo.invalid', 'demo', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: demoFetch },
  });
}

/** Cliente con la sesión del usuario, aunque el navegador conserve la cookie de demo. */
export async function createSessionClient(): Promise<SupabaseClient> {
  if (
    !process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    throw new Error('Supabase no configurado.');
  }
  return createAnonServerClient(await cookies());
}

export async function createClient(): Promise<SupabaseClient> {
  if (await isDemoActive()) return createDemoClient();
  return createSessionClient();
}
