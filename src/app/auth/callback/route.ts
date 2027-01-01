import { activateFamilyAccounts } from '@/lib/family-auth';
import { DEMO_COOKIE } from '@/lib/demo-constants';
import { safeNextPath } from '@/lib/safe-next';
import { createSessionClient } from '@/lib/supabase/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const next = safeNextPath(searchParams.get('next'), '/portal');
  const supabase = await createSessionClient();

  let signedIn = false;
  if (code) {
    const { data } = await supabase.auth.exchangeCodeForSession(code);
    signedIn = Boolean(data.user);
  } else if (tokenHash) {
    const { data } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: (searchParams.get('type') ?? 'email') as EmailOtpType,
    });
    signedIn = Boolean(data.user);
  }

  if (!signedIn) {
    const login = next.startsWith('/familias') ? '/familias/login' : '/login';
    return NextResponse.redirect(`${origin}${login}?error=link`);
  }

  await activateFamilyAccounts(supabase);
  const response = NextResponse.redirect(`${origin}${next}`);
  response.cookies.delete(DEMO_COOKIE);
  return response;
}
