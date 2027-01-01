'use client';

import { useActionState, useState } from 'react';
import { submitRegistration, type RegistrationState } from '@/app/actions/club-registrations';
import { DAY_FIELD_CLASS, DAY_TEXTAREA_CLASS, DayField, DayMessage } from '@/components/dia/fields';
import { Button } from '@/components/ui/button';
import { CLUB_PRACTICED_SPORT_LABELS } from '@/lib/club-practiced-sports';
import { ageOn, type PublicRegistrationForm } from '@/lib/club-registrations';

const IDLE: RegistrationState = { ok: false, message: '' };

export function RegistrationPublicForm({ token, form }: { token: string; form: PublicRegistrationForm }) {
  const [state, action, pending] = useActionState(submitRegistration.bind(null, token), IDLE);
  const [values, setValues] = useState<Record<string, string>>({ sport: form.sports[0] });
  const [privacy, setPrivacy] = useState(false);
  const [image, setImage] = useState(false);

  if (state.ok) {
    return (
      <div className="space-y-3 rounded-2xl border border-primary/30 bg-primary/10 p-5" role="status">
        <h2 className="text-lg font-semibold">Solicitud enviada</h2>
        <p className="text-sm text-muted-foreground">{form.club_name} la revisará y se pondrá en contacto contigo.</p>
        {form.payment_instructions ? <p className="whitespace-pre-line text-sm">{form.payment_instructions}</p> : null}
      </div>
    );
  }

  // Campos controlados: React vacía el formulario tras cada envío y un error borraría lo escrito.
  const field = (name: string) => ({
    name,
    value: values[name] ?? '',
    onChange: (e: { target: { value: string } }) => setValues((current) => ({ ...current, [name]: e.target.value })),
    className: DAY_FIELD_CLASS,
  });
  const adult = Boolean(values.birthDate) && ageOn(values.birthDate, new Date().toISOString().slice(0, 10)) >= 18;

  return (
    <form action={action} className="space-y-6">
      <fieldset className="space-y-4">
        <legend className="mb-3 text-lg font-semibold">Jugador</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <DayField label="Nombre"><input required maxLength={60} {...field('firstName')} /></DayField>
          <DayField label="Apellidos"><input required maxLength={80} {...field('lastName')} /></DayField>
        </div>
        <DayField label="Fecha de nacimiento"><input type="date" required {...field('birthDate')} /></DayField>
        <DayField label="Deporte">
          <select {...field('sport')}>
            {form.sports.map((sport) => <option key={sport} value={sport}>{CLUB_PRACTICED_SPORT_LABELS[sport]}</option>)}
          </select>
        </DayField>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-3 text-lg font-semibold">{adult ? 'Contacto' : 'Padre, madre o tutor'}</legend>
        {adult ? null : (
          <div className="grid gap-4 sm:grid-cols-2">
            <DayField label="Nombre"><input required maxLength={60} autoComplete="given-name" {...field('contactFirstName')} /></DayField>
            <DayField label="Apellidos"><input required maxLength={80} autoComplete="family-name" {...field('contactLastName')} /></DayField>
          </div>
        )}
        <DayField label="Email" hint="Con este email entrarás en el portal de familias.">
          <input type="email" required maxLength={160} autoComplete="email" {...field('contactEmail')} />
        </DayField>
        <DayField label="Teléfono"><input type="tel" required maxLength={30} autoComplete="tel" {...field('contactPhone')} /></DayField>
        <DayField label="Comentarios (opcional)" hint="No escribas datos de salud. Si hace falta, el club te los pedirá aparte.">
          <textarea rows={3} maxLength={500} {...field('notes')} className={DAY_TEXTAREA_CLASS} />
        </DayField>
      </fieldset>

      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" />

      <div className="space-y-3 rounded-2xl border border-primary/20 p-4 text-sm">
        <details>
          <summary className="min-h-8 cursor-pointer font-medium">Política de privacidad de {form.club_name}</summary>
          <p className="mt-2 max-h-64 overflow-y-auto whitespace-pre-line text-muted-foreground">{form.privacy_text}</p>
        </details>
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" name="privacy" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[hsl(var(--primary))]" />
          <span>La he leído y acepto que el club trate estos datos para la inscripción.</span>
        </label>
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" name="imageConsent" checked={image} onChange={(e) => setImage(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[hsl(var(--primary))]" />
          <span>Opcional: autorizo al club a publicar fotos y vídeos en los que aparezca.</span>
        </label>
      </div>

      <DayMessage state={state} />
      <Button type="submit" className="h-12 w-full text-base" disabled={pending}>{pending ? 'Enviando…' : 'Enviar solicitud'}</Button>
    </form>
  );
}
