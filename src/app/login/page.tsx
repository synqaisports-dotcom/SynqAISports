import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SynqBrandLockup } from '@/components/brand/SynqBrandLockup';
import { LoginForm } from '@/components/auth/LoginForm';
import { getDictionary } from '@/lib/i18n/dictionaries';
import { getLocale } from '@/lib/i18n/get-locale';
import { isDemoActive } from '@/lib/demo';
import { DEMO_ENTRY_PATH, isDemoModeEnv } from '@/lib/demo-constants';
import { getFamilyContext } from '@/lib/family-auth';
import { getStaffContext } from '@/lib/portal';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';

type Props = { searchParams: Promise<{ error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const locale = await getLocale();
  const dict = getDictionary(locale);
  const { error } = await searchParams;
  const vercelDemo = isDemoModeEnv();

  // Con sesión abierta cada persona va a su portal. Quien no tiene ninguno se queda aquí con el aviso.
  if (isSupabaseConfigured() && !(await isDemoActive())) {
    if (await getStaffContext(await createClient())) redirect('/portal');
    if (await getFamilyContext()) redirect('/familias');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-synq-navy px-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-synq-slate/40 p-8">
        <SynqBrandLockup layout="stacked" iconSize={88} wordmarkSize="lg" showTagline className="mb-8" />
        <h1 className="font-serif-display text-2xl text-white">
          {vercelDemo ? 'Portal de pruebas' : dict.login.title}
        </h1>
        <p className="mt-2 text-sm text-synq-muted">
          {vercelDemo
            ? 'Entra al club sin contraseña. Vercel es tu entorno de prueba.'
            : dict.login.subtitle}
        </p>

        {vercelDemo ? (
          <div className="mt-6 space-y-3">
            <Link
              href={DEMO_ENTRY_PATH}
              className="flex w-full items-center justify-center rounded-full bg-gradient-to-r from-synq-pitch to-synq-accent py-3 text-sm font-semibold text-white shadow-lg shadow-synq-pitch/20 hover:brightness-110"
            >
              Entrar al portal del club
            </Link>
          </div>
        ) : null}

        {error === 'no_club' && !vercelDemo && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
            <p className="font-semibold">Tu usuario no está vinculado a ningún club.</p>
            <p className="mt-2 text-amber-100/90">Pide a la dirección de tu club que te dé acceso desde Configuración.</p>
          </div>
        )}

        {!vercelDemo && (
          <div className="mt-8">
            <Suspense fallback={<p className="text-sm text-synq-muted">…</p>}>
              <LoginForm dict={dict} />
            </Suspense>
            <p className="mt-6 border-t border-white/10 pt-4 text-center text-sm text-synq-muted">
              ¿Tu hijo juega en el club?{' '}
              <Link href="/familias/login" className="text-synq-accent hover:underline">Portal de familias</Link>
            </p>
            <p className="mt-2 text-center text-sm">
              <Link href={DEMO_ENTRY_PATH} className="text-synq-muted hover:text-white">Ver la demo sin cuenta</Link>
            </p>
          </div>
        )}

        {vercelDemo && (
          <p className="mt-6 text-center text-xs text-synq-muted">
            Login con email desactivado en pruebas. Lo activaremos en producción real.
          </p>
        )}
      </div>
    </div>
  );
}
