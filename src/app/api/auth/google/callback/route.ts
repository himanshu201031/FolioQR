import { NextResponse } from 'next/server';
import {
  decodeHandshake,
  fetchGoogleIdentity,
  googleOAuthConfig,
  OAUTH_COOKIE,
  OAUTH_COOKIE_PATH,
  statesMatch,
  type GoogleIdentity,
} from '@/server/google-oauth.ts';
import { publicRoute, resolvePublicOrigin } from '@/server/http.ts';
import { upsertGoogleUser } from '@/server/services/users.ts';
import { createSession, setSessionCookie } from '@/server/session.ts';

export const GET = publicRoute(async ({ request }) => {
  const origin = resolvePublicOrigin(request.headers);
  const query = request.nextUrl.searchParams;
  const redirect = (path: string) => {
    const response = NextResponse.redirect(`${origin}${path}`);
    response.cookies.set(OAUTH_COOKIE, '', { path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return response;
  };

  if (query.get('error')) return redirect('/login?error=google_cancelled');

  const config = googleOAuthConfig();
  const handshake = decodeHandshake(request.cookies.get(OAUTH_COOKIE)?.value);
  const code = query.get('code');
  if (!config || !handshake || !code || !statesMatch(handshake.state, query.get('state'))) {
    return redirect('/login?error=google_failed');
  }

  let identity: GoogleIdentity;
  try {
    identity = await fetchGoogleIdentity(config, origin, code, handshake.verifier);
  } catch (error) {
    console.error('Google sign-in failed:', error);
    return redirect('/login?error=google_failed');
  }
  if (!identity.emailVerified) return redirect('/login?error=google_unverified');

  const profile = await upsertGoogleUser(identity);
  const destination = handshake.next ?? (profile.role === 'admin' ? '/admin' : '/dashboard');
  return setSessionCookie(redirect(destination), await createSession(profile.uid));
});
