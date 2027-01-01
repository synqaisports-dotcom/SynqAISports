import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** 16 px de letra: con menos, iOS amplía la pantalla al tocar el campo. */
export const DAY_FIELD_CLASS = 'portal-field-surface h-11 w-full min-w-0 rounded-md border px-3 text-base';
export const DAY_TEXTAREA_CLASS = 'portal-field-surface w-full rounded-md border px-3 py-2 text-base';

export function DayField({ label, hint, className, children }: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn('block min-w-0', className)}>
      <span className="mb-1.5 block text-sm font-medium text-foreground">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function DayMessage({ state }: { state: { ok: boolean; message: string } }) {
  if (!state.message) return null;
  return (
    <p role="status" className={cn('text-sm', state.ok ? 'text-primary' : 'text-destructive')}>
      {state.message}
    </p>
  );
}

export function DayEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-primary/25 p-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
