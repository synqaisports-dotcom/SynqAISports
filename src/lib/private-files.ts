import type { SupabaseClient } from '@supabase/supabase-js';
import { isDemoActive } from '@/lib/demo';

const BUCKET = 'club-private';
const ROUTE = '/api/archivo/';
const DEMO_MAX_BYTES = 1024 * 1024;

/**
 * Fotos y documentos de personas. Guarda en el cubo privado y devuelve una ruta interna
 * que comprueba la sesión en cada lectura, nunca una URL pública.
 */
export async function savePrivateFile(
  supabase: SupabaseClient,
  path: string,
  file: File,
  contentType: string
): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (await isDemoActive()) {
    if (file.size > DEMO_MAX_BYTES) return { ok: false, message: 'too_large' };
    const data = Buffer.from(await file.arrayBuffer()).toString('base64');
    return { ok: true, url: `data:${contentType};base64,${data}` };
  }

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert: true, contentType });
  if (error) {
    console.error('savePrivateFile', error);
    return { ok: false, message: 'upload_error' };
  }
  return { ok: true, url: `${ROUTE}${path}` };
}

export async function signPrivateFile(supabase: SupabaseClient, path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60);
  return data?.signedUrl ?? null;
}
