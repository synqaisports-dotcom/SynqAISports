'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { createAnnouncement, deleteAnnouncement, type DayState } from '@/app/actions/club-events';
import { DAY_FIELD_CLASS, DAY_TEXTAREA_CLASS, DayEmpty, DayField, DayMessage } from '@/components/dia/fields';
import { ShareButton } from '@/components/dia/ShareButton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { ClubAnnouncement } from '@/lib/club-announcements';
import type { TeamOption } from '@/lib/club-events';
import { clubDayLabel, clubHour } from '@/lib/club-time';

const IDLE: DayState = { ok: false, message: '' };

export function AnnouncementsPanel({ items, teams, canNotifyClub, timeZone }: {
  items: ClubAnnouncement[];
  teams: TeamOption[];
  canNotifyClub: boolean;
  timeZone: string;
}) {
  const [state, action, pending] = useActionState(createAnnouncement, IDLE);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Avisos</h1>
      {canNotifyClub || teams.length ? (
        <form ref={formRef} action={action} className="space-y-4 rounded-2xl border border-primary/25 bg-card/60 p-4">
          <DayField label="Para">
            <select name="teamId" className={DAY_FIELD_CLASS}>
              {canNotifyClub ? <option value="">Todo el club</option> : null}
              {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
            </select>
          </DayField>
          <DayField label="Título"><input name="title" required maxLength={120} className={DAY_FIELD_CLASS} /></DayField>
          <DayField label="Mensaje"><textarea name="body" required rows={4} maxLength={2000} className={DAY_TEXTAREA_CLASS} /></DayField>
          <DayMessage state={state} />
          <Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? 'Publicando…' : 'Publicar aviso'}</Button>
          <p className="text-xs text-muted-foreground">
            Aparece en el portal de familias. Para que llegue al momento, pulsa después «Enviar» y elige el grupo de WhatsApp.
          </p>
        </form>
      ) : null}

      {items.length === 0 ? <DayEmpty>Todavía no hay avisos.</DayEmpty> : (
        <ul className="space-y-3">
          {items.map((item) => (
            <AnnouncementCard
              key={item.id} item={item} timeZone={timeZone}
              canDelete={canNotifyClub || teams.some((team) => team.id === item.team_id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function AnnouncementCard({ item, timeZone, canDelete }: { item: ClubAnnouncement; timeZone: string; canDelete: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <li className="space-y-3 rounded-2xl border border-primary/20 p-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-medium">{item.title}</h2>
          <Badge variant="outline" className="shrink-0">{item.team_name ?? 'Todo el club'}</Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {clubDayLabel(item.created_at, timeZone)}, {clubHour(item.created_at, timeZone)}
        </p>
      </div>
      <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{item.body}</p>
      {canDelete ? (
        <div className="flex gap-2">
          <ShareButton path="/familias" text={`${item.title}\n${item.body}\n`} label="Enviar" />
          <Button
            variant={confirm ? 'destructive' : 'ghost'} className="h-11" disabled={pending}
            onClick={() => (confirm ? startTransition(async () => void (await deleteAnnouncement(item.id))) : setConfirm(true))}
          >
            <Trash2 />{confirm ? 'Confirmar' : 'Borrar'}
          </Button>
        </div>
      ) : null}
    </li>
  );
}
