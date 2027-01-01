'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';

type Status = 'checking' | 'ready' | 'invalid' | 'saving';

export function PasswordForm() {
  const [status, setStatus] = useState<Status>('checking');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      if (!isSupabaseConfigured()) return setStatus('invalid');
      // Las invitaciones llegan con la sesión en el fragmento de la URL, que el servidor no ve.
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const access_token = hash.get('access_token');
      const refresh_token = hash.get('refresh_token');
      const supabase = createClient();
      if (access_token && refresh_token) {
        await supabase.auth.setSession({ access_token, refresh_token });
        window.history.replaceState(null, '', window.location.pathname);
      }
      const { data } = await supabase.auth.getUser();
      setStatus(data.user ? 'ready' : 'invalid');
    })();
  }, []);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setStatus('saving');
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) {
      setError('No se pudo guardar. Usa al menos 10 caracteres y evita contraseñas muy comunes.');
      setStatus('ready');
      return;
    }
    await fetch('/demo/salir', { method: 'POST' });
    window.location.href = '/portal';
  }

  if (status === 'checking') return <p className="mt-6 text-sm text-synq-muted">Comprobando el enlace…</p>;
  if (status === 'invalid') {
    return (
      <p className="mt-6 text-sm text-amber-100">
        El enlace ha caducado o ya se ha usado. Pide uno nuevo desde{' '}
        <Link href="/login" className="text-synq-accent underline">
          el acceso al portal
        </Link>
        .
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label htmlFor="new-password" className="mb-1 block text-xs text-synq-muted">
          Contraseña nueva (mínimo 10 caracteres)
        </label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="h-12 w-full rounded-lg border border-white/10 bg-synq-navy/80 px-3 text-base text-white"
        />
      </div>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      <button
        type="submit"
        disabled={status === 'saving'}
        className="h-12 w-full rounded-full bg-synq-pitch text-sm font-semibold text-white hover:bg-synq-accent disabled:opacity-50"
      >
        {status === 'saving' ? 'Guardando…' : 'Guardar y entrar'}
      </button>
    </form>
  );
}
