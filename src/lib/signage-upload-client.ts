import { getSignageUploadTarget, uploadSignageMedia } from '@/app/actions/signage';
import { validateSignageUpload } from '@/lib/signage-media';
import { createClient } from '@/lib/supabase/client';

const MIME_BY_EXTENSION: Record<string, string> = { svg: 'image/svg+xml', mp3: 'audio/mpeg' };

/**
 * Sube del navegador al almacén sin pasar por el servidor web, que corta a los 4,5 MB
 * y dejaría fuera cualquier vídeo. Los permisos los aplica el propio almacén.
 */
export async function uploadSignageFile(
  file: File
): Promise<{ ok: boolean; url?: string; message?: string }> {
  const validation = validateSignageUpload(file);
  if (!validation.ok) return validation;

  const target = await getSignageUploadTarget();
  if (!target) return { ok: false, message: 'unauthorized' };
  if (target.demo) {
    const form = new FormData();
    form.set('file', file);
    return uploadSignageMedia(form);
  }

  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const path = `${target.clubId}/signage/${Date.now()}.${extension}`;
  const bucket = createClient().storage.from('signage-media');
  const { error } = await bucket.upload(path, file, {
    contentType: MIME_BY_EXTENSION[extension] ?? file.type,
  });
  if (error) {
    console.error('uploadSignageFile', error);
    return { ok: false, message: 'upload_error' };
  }
  return { ok: true, url: bucket.getPublicUrl(path).data.publicUrl };
}
