'use client';

import { useActionState } from 'react';
import { closeMonth } from '@/app/actions/club-billing';

export function CloseMonthForm({ month, label }: { month: string; label: string }) {
  const [state, action, pending] = useActionState(closeMonth, { ok: true, message: '' });
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Se guardará el recuento de hoy como ${label}. Después no se puede cambiar. ¿Continuar?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="month" value={month} />
      <button type="submit" disabled={pending} className="synq-btn-primary !px-4 !py-2.5">Cerrar {label}</button>
      {state.message ? (
        <p role="status" className={`mt-2 text-sm ${state.ok ? 'text-synq-accent' : 'text-red-300'}`}>{state.message}</p>
      ) : null}
    </form>
  );
}
