import { NextResponse } from 'next/server';
import { safeNextPath } from '@/lib/validation/auth.ts';
import {
  buildGoogleAuthUrl,
  createHandshake,
  encodeHandshake,
  googleOAuthConfig,
  OAUTH_COOKIE,
  OAUTH_COOKIE_MAX_AGE_SECONDS,
  OAUTH_COOKIE_PATH,
} from '@/server/google-oauth.ts';
import { publicRoute, resolvePublicOrigin } from '@/server/http.ts';
import { cookieBaseOptions } from '@/server/session.ts';

// Starts the Google OAuth authorization-code flow (state + PKCE kept in a short-lived cookie)
export const GET = publicRoute(({ request }) => {
  const origin = resolvePublicOrigin(request.headers);
  const config = googleOAuthConfig();
  if (!config) {
    return NextResponse.redirect(`${origin}/login?error=google_unavailable`);
  }
  const handshake = createHandshake(safeNextPath(request.nextUrl.searchParams.get('next')));
  const response = NextResponse.redirect(buildGoogleAuthUrl(config, origin, handshake));
  response.cookies.set(OAUTH_COOKIE, encodeHandshake(handshake), {
    ...cookieBaseOptions,
    path: OAUTH_COOKIE_PATH,
    maxAge: OAUTH_COOKIE_MAX_AGE_SECONDS,
  });
  return response;
});
