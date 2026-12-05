import { signUpSchema } from '@/lib/validation/auth.ts';
import { HttpError } from '@/server/errors.ts';
import { clientIp, parseBody, publicRoute } from '@/server/http.ts';
import { assertSameOrigin } from '@/server/origin.ts';
import { signupRateLimiter } from '@/server/security/rate-limit.ts';
import { createPasswordUser } from '@/server/services/users.ts';
import { createSession, sessionResponse } from '@/server/session.ts';

export const POST = publicRoute(async ({ request }) => {
  assertSameOrigin(request);
  const limit = signupRateLimiter.consume(clientIp(request));
  if (!limit.allowed) {
    throw new HttpError('Too many sign-up attempts. Please try again later.', 429, {
      'Retry-After': String(limit.retryAfterSeconds),
    });
  }
  const data = await parseBody(request, signUpSchema, 'Invalid sign-up details.');
  const profile = await createPasswordUser(data);
  return sessionResponse(profile, await createSession(profile.uid), 201);
});
