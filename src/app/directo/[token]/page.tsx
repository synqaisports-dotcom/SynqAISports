import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LiveBoard } from '@/components/dia/LiveBoard';
import { PublicFrame } from '@/components/dia/PublicFrame';
import { loadLivePage } from '@/lib/club-day-data';
import { eventSides } from '@/lib/club-events';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await loadLivePage((await params).token);
  if (!page) return { title: 'Marcador · SynqAI' };
  const title = `${eventSides(page.match).join(' - ')} · ${page.club.name}`;
  return { title, description: 'Marcador en directo.', robots: { index: false } };
}

export default async function LivePage({ params }: Props) {
  const page = await loadLivePage((await params).token);
  if (!page) notFound();
  const { club, match } = page;
  return (
    <PublicFrame clubName={club.name} clubLogoUrl={club.logo_url} sponsors={club.sponsors}>
      <LiveBoard initial={match} timeZone={club.time_zone} />
      <p className="text-center">
        <Link href={`/directo/club/${club.slug}`} className="inline-flex h-11 items-center text-sm text-primary underline underline-offset-4">
          Todos los partidos del club
        </Link>
      </p>
    </PublicFrame>
  );
}
