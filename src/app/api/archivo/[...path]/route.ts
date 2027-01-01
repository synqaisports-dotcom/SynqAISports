import { signPrivateFile } from '@/lib/private-files';
import { createSessionClient } from '@/lib/supabase/server';
import { NextResponse } from 'next/server';

type Props = { params: Promise<{ path: string[] }> };

export async function GET(_request: Request, { params }: Props) {
  const { path } = await params;
  const url = await signPrivateFile(await createSessionClient(), path.join('/'));
  if (!url) return new NextResponse('No disponible', { status: 404 });
  return NextResponse.redirect(url, { headers: { 'Cache-Control': 'private, no-store' } });
}
