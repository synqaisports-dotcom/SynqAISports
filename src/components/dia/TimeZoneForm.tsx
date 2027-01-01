'use client';

import { useActionState } from 'react';
import { saveTimeZone, type DayState } from '@/app/actions/club-events';
import { DAY_FIELD_CLASS, DayField, DayMessage } from '@/components/dia/fields';
import { Button } from '@/components/ui/button';
import { CLUB_TIME_ZONES } from '@/lib/club-time';

const IDLE: DayState = { ok: false, message: '' };

export function TimeZoneForm({ value }: { value: string }) {
  const [state, action, pending] = useActionState(saveTimeZone, IDLE);
  return (
    <form action={action} className="mt-10 max-w-2xl space-y-3">
      <div className="flex items-end gap-2">
        <DayField label="Zona horaria del club" className="flex-1">
          <select name="timezone" defaultValue={value} className={DAY_FIELD_CLASS}>
            {CLUB_TIME_ZONES.map((zone) => <option key={zone.value} value={zone.value}>{zone.label}</option>)}
          </select>
        </DayField>
        <Button type="submit" variant="outline" className="h-11" disabled={pending}>Guardar</Button>
      </div>
      <DayMessage state={state} />
    </form>
  );
}
