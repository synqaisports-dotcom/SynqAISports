import { DEMO_COOKIE } from '@/lib/demo-constants';
import { NextResponse } from 'next/server';

export async function POST() {
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete(DEMO_COOKIE);
  return response;
}
