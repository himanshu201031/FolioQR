import crypto from 'node:crypto';
import { z } from 'zod';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export const OAUTH_COOKIE = 'folioqr_oauth';
export const OAUTH_COOKIE_PATH = '/api/auth/google';
export const OAUTH_COOKIE_MAX_AGE_SECONDS = 10 * 60;

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
}

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

const handshakeSchema = z.object({
  state: z.string().min(1),
  verifier: z.string().min(1),
  next: z.string().nullable(),
});
export type OAuthHandshake = z.infer<typeof handshakeSchema>;

const tokenSchema = z.object({ access_token: z.string().min(1) });
const userInfoSchema = z.object({
  sub: z.string().min(1),
  email: z.string().min(3),
  email_verified: z.boolean().optional(),
  name: z.string().optional(),
});

export function googleOAuthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export const googleRedirectUri = (origin: string) => `${origin}/api/auth/google/callback`;

const randomToken = () => crypto.randomBytes(32).toString('base64url');

export function createHandshake(next: string | null): OAuthHandshake {
  return { state: randomToken(), verifier: randomToken(), next };
}

export const encodeHandshake = (handshake: OAuthHandshake) =>
  Buffer.from(JSON.stringify(handshake)).toString('base64url');

export function decodeHandshake(cookieValue: string | undefined): OAuthHandshake | null {
  if (!cookieValue) return null;
  try {
    const parsed = handshakeSchema.safeParse(JSON.parse(Buffer.from(cookieValue, 'base64url').toString()));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function statesMatch(expected: string, received: string | null): boolean {
  if (!received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function buildGoogleAuthUrl(config: GoogleOAuthConfig, origin: string, handshake: OAuthHandshake): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: googleRedirectUri(origin),
    response_type: 'code',
    scope: 'openid email profile',
    state: handshake.state,
    code_challenge: crypto.createHash('sha256').update(handshake.verifier).digest('base64url'),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `${AUTH_URL}?${params}`;
}

export async function fetchGoogleIdentity(
  config: GoogleOAuthConfig,
  origin: string,
  code: string,
  verifier: string
): Promise<GoogleIdentity> {
  const tokenRes = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: googleRedirectUri(origin),
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) {
    throw new Error(`Google token exchange failed (${tokenRes.status}).`);
  }
  const { access_token: accessToken } = tokenSchema.parse(await tokenRes.json());

  const userRes = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!userRes.ok) {
    throw new Error(`Google profile lookup failed (${userRes.status}).`);
  }
  const info = userInfoSchema.parse(await userRes.json());
  return {
    sub: info.sub,
    email: info.email,
    emailVerified: info.email_verified === true,
    name: info.name?.trim() || null,
  };
}
