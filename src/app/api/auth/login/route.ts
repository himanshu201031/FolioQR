import { loginSchema } from '@/lib/validation/auth.ts';
import { HttpError } from '@/server/errors.ts';
import { clientIp, parseBody, publicRoute } from '@/server/http.ts';
import { assertSameOrigin } from '@/server/origin.ts';
import { loginRateLimiter } from '@/server/security/rate-limit.ts';
import { verifyPasswordLogin } from '@/server/services/users.ts';
import { createSession, sessionResponse } from '@/server/session.ts';

export const POST = publicRoute(async ({ request }) => {
  assertSameOrigin(request);
  const data = await parseBody(request, loginSchema, 'Invalid sign-in details.');
  const limit = loginRateLimiter.consume(`${clientIp(request)}:${data.email}`);
  if (!limit.allowed) {
    throw new HttpError('Too many attempts. Please wait a moment and try again.', 429, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }
  const profile = await verifyPasswordLogin(data.email, data.password);
  if (!profile) {
    throw new HttpError('Incorrect email or password. Please check your credentials and try again.', 401);
  }
  return sessionResponse(profile, await createSession(profile.uid));
});
