'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { safeNextPath } from '@/lib/safe-next';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { Dictionary } from '@/lib/i18n/dictionaries';

type Props = { dict: Dictionary };

export function LoginForm({ dict }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = safeNextPath(searchParams.get('next'), '/portal');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isSupabaseConfigured()) {
    return (
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
        {dict.login.notConfigured}
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) {
        setError(dict.login.error);
        return;
      }
      await fetch('/demo/salir', { method: 'POST' });
      router.push(next);
      router.refresh();
    } catch {
      setError(dict.login.error);
    } finally {
      setLoading(false);
    }
  }

  async function handleReset() {
    setError('');
    setNotice('');
    if (!email.includes('@')) {
      setError('Escribe tu email arriba y vuelve a pulsar.');
      return;
    }
    await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/cuenta/clave`,
    });
    setNotice('Si tu email tiene acceso, recibirás un enlace para crear una contraseña nueva.');
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="mb-1 block text-xs text-synq-muted">{dict.login.email}</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="w-full rounded-lg border border-white/10 bg-synq-navy/80 px-3 py-2 text-sm text-white"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs text-synq-muted">{dict.login.password}</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          className="w-full rounded-lg border border-white/10 bg-synq-navy/80 px-3 py-2 text-sm text-white"
        />
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      {notice && <p className="text-sm text-emerald-300">{notice}</p>}
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-synq-pitch py-3 text-sm font-semibold text-white hover:bg-synq-accent disabled:opacity-50"
      >
        {loading ? '…' : dict.login.submit}
      </button>
      <button
        type="button"
        onClick={handleReset}
        className="block w-full text-center text-sm text-synq-muted hover:text-white"
      >
        He olvidado mi contraseña
      </button>
      <Link href="/" className="block text-center text-sm text-synq-muted hover:text-white">
        {dict.login.back}
      </Link>
    </form>
  );
}
