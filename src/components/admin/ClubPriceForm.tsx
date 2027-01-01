'use client';

import { useActionState } from 'react';
import { saveClubPrice } from '@/app/actions/club-billing';

const FIELD = 'mt-1 h-11 w-full rounded-lg border border-white/10 bg-synq-navy/80 px-3 text-white';
const text = (value: number | null) => (value === null ? '' : value.toFixed(2).replace('.', ','));

export function ClubPriceForm({ clubId, rate, cap }: { clubId: string; rate: number; cap: number | null }) {
  const [state, action, pending] = useActionState(saveClubPrice, { ok: true, message: '' });
  return (
    <details className="pb-3 text-sm">
      <summary className="inline-flex min-h-8 cursor-pointer items-center text-synq-accent">Cambiar precio</summary>
      <form action={action} className="mt-2 flex flex-wrap items-end gap-3">
        <input type="hidden" name="clubId" value={clubId} />
        <label className="min-w-28 flex-1 text-synq-muted">
          € por jugador
          <input name="rate" inputMode="decimal" required defaultValue={text(rate)} className={FIELD} />
        </label>
        <label className="min-w-28 flex-1 text-synq-muted">
          Tope al mes (€)
          <input name="cap" inputMode="decimal" placeholder="Sin tope" defaultValue={text(cap)} className={FIELD} />
        </label>
        <button type="submit" disabled={pending} className="synq-btn-ghost !px-4 !py-2.5">Guardar</button>
      </form>
      {state.message ? (
        <p role="status" className={`mt-2 ${state.ok ? 'text-synq-accent' : 'text-red-300'}`}>{state.message}</p>
      ) : null}
    </details>
  );
}
