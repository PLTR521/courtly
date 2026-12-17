import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { safeDestination, siteUrl } from '@/lib/auth/config';
import { sessionClient } from '@/lib/auth/server';

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const client = await sessionClient();
  const code = query.get('code');
  const token = query.get('token_hash');
  const type = query.get('type');
  if (client) {
    const result = code ? await client.auth.exchangeCodeForSession(code)
      : token && (type === 'email' || type === 'signup' || type === 'recovery')
        ? await client.auth.verifyOtp({ token_hash: token, type }) : null;
    if (result && !result.error) {
      const recoveryUser = !code && type === 'recovery' && result.data.user;
      const next = recoveryUser ? '/reset-password' : safeDestination(query.get('next'));
      if (recoveryUser) {
        (await cookies()).set('courtly-recovery', recoveryUser.id, { httpOnly: true, sameSite: 'lax', secure: siteUrl().protocol === 'https:', path: '/', maxAge: 900 });
      }
      return NextResponse.redirect(new URL(next, siteUrl()));
    }
  }
  return NextResponse.redirect(new URL('/login?notice=oauth_failed', siteUrl()));
}
