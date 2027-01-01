import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicFrame } from '@/components/dia/PublicFrame';
import { RegistrationPublicForm } from '@/components/dia/RegistrationPublicForm';
import { loadPublicRegistrationForm } from '@/lib/club-day-data';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const form = await loadPublicRegistrationForm((await params).token);
  return { title: form ? `${form.title} · ${form.club_name}` : 'Inscripción · SynqAI', robots: { index: false } };
}

export default async function RegistrationPage({ params }: Props) {
  const { token } = await params;
  const form = await loadPublicRegistrationForm(token);
  if (!form) notFound();
  const { club_id: _clubId, ...publicForm } = form;
  return (
    <PublicFrame clubName={form.club_name} clubLogoUrl={form.club_logo_url}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{form.title}</h1>
        {form.intro ? <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{form.intro}</p> : null}
      </div>
      <RegistrationPublicForm token={token} form={publicForm} />
    </PublicFrame>
  );
}
