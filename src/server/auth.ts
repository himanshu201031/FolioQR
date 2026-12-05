import type { NextRequest } from 'next/server';
import { HttpError } from './errors.ts';
import { assertSameOrigin } from './origin.ts';
import type { UserProfile } from './services/users.ts';
import { getSessionProfile, SESSION_COOKIE } from './session.ts';

async function resolveProfileFromSession(request: NextRequest): Promise<UserProfile | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return null;
  }
  assertSameOrigin(request);
  return getSessionProfile(token);
}

export async function getOptionalProfile(request: NextRequest): Promise<UserProfile | null> {
  try {
    return await resolveProfileFromSession(request);
  } catch {
    // Public endpoints proceed anonymously if the session is invalid or missing
    return null;
  }
}

export async function requireAuth(request: NextRequest): Promise<UserProfile> {
  const profile = await resolveProfileFromSession(request);
  if (!profile) {
    throw new HttpError('Authentication required.', 401);
  }
  return profile;
}

export async function requireAdmin(request: NextRequest): Promise<UserProfile> {
  const profile = await requireAuth(request);
  if (profile.role !== 'admin') {
    throw new HttpError('Administrator privileges required.', 403);
  }
  return profile;
}
