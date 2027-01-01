import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ScorePad } from '@/components/dia/ScorePad';
import { PageContainer } from '@/components/portal/PageContainer';
import { requireClubId } from '@/lib/auth-staff';
import { loadEventDetail } from '@/lib/club-day-data';

export const metadata: Metadata = { title: 'Marcador · SynqAI' };

type Props = { params: Promise<{ id: string }> };

export default async function ScorePage({ params }: Props) {
  if (!(await requireClubId())) redirect('/login');
  const { id } = await params;
  const detail = await loadEventDetail(id);
  if (!detail || !detail.canManage || detail.event.kind !== 'match') notFound();

  return (
    <PageContainer>
      <ScorePad event={detail.event} initialScores={detail.scores} />
    </PageContainer>
  );
}
