import { NextResponse } from 'next/server';
import { loadLiveMatch } from '@/lib/club-day-data';

type Props = { params: Promise<{ token: string }> };

export async function GET(_request: Request, { params }: Props) {
  const { token } = await params;
  const match = await loadLiveMatch(token);
  if (!match) return NextResponse.json(null, { status: 404 });
  // La caché compartida absorbe a la grada: muchas personas mirando cuestan una consulta cada pocos segundos.
  const cache = token.startsWith('demo-') ? 'no-store' : 'public, s-maxage=5, stale-while-revalidate=10';
  return NextResponse.json(match, { headers: { 'Cache-Control': cache } });
}
