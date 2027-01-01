'use client';

import { useActionState } from 'react';
import { reviewFoundingLead } from '@/app/actions/founding';

export function LeadReviewForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(reviewFoundingLead, { ok: true, message: '' });
  return (
    <form action={action} className="mt-4 flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <button type="submit" name="decision" value="approved" disabled={pending} className="synq-btn-primary !px-4 !py-2">
        Aprobar founding
      </button>
      <button type="submit" name="decision" value="rejected" disabled={pending} className="synq-btn-ghost !px-4 !py-2">
        Rechazar
      </button>
      {state.message ? (
        <p role="status" className={`text-sm ${state.ok ? 'text-synq-accent' : 'text-red-300'}`}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
