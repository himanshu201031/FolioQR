import crypto from 'node:crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { db } from '../db/index.ts';
import { admins, sessions, users } from '../db/schema.ts';
import { toAdminProfile, toProfile, type UserProfile } from './services/users.ts';

export const SESSION_COOKIE = 'folioqr_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export const cookieBaseOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
} as const;

// Only the SHA-256 of the cookie token is stored, so a database leak does not expose live sessions.
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export async function createSession(userUid: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  await db.delete(sessions).where(and(eq(sessions.userUid, userUid), lt(sessions.expiresAt, new Date(now))));
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userUid,
    expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000),
  });
  return token;
}

export async function getSessionProfile(token: string): Promise<UserProfile | null> {
  const [row] = await db
    .select({ user: users, admin: admins })
    .from(sessions)
    .leftJoin(users, eq(users.uid, sessions.userUid))
    .leftJoin(admins, eq(admins.uid, sessions.userUid))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  // Read on every request, so removing a row from `admins` revokes console access immediately.
  if (row?.admin) return toAdminProfile(row.admin);
  return row?.user ? toProfile(row.user) : null;
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export function setSessionCookie<T extends NextResponse>(response: T, token: string): T {
  response.cookies.set(SESSION_COOKIE, token, { ...cookieBaseOptions, path: '/', maxAge: SESSION_TTL_SECONDS });
  return response;
}

export function sessionResponse(profile: UserProfile, token: string, status = 200): NextResponse {
  return setSessionCookie(NextResponse.json({ profile }, { status }), token);
}
