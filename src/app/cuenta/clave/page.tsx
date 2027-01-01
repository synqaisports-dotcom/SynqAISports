import type { Metadata } from 'next';
import { SynqBrandLockup } from '@/components/brand/SynqBrandLockup';
import { PasswordForm } from '@/components/auth/PasswordForm';

export const metadata: Metadata = { title: 'Crear contraseña · SynqAI', robots: { index: false } };

export default function PasswordPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-synq-navy px-6">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-synq-slate/40 p-8">
        <SynqBrandLockup layout="stacked" iconSize={72} wordmarkSize="md" className="mb-6" />
        <h1 className="text-2xl font-semibold text-white">Crea tu contraseña</h1>
        <p className="mt-2 text-sm text-synq-muted">La usarás para entrar al portal de tu club.</p>
        <PasswordForm />
      </div>
    </div>
  );
}
