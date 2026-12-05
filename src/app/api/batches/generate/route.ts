import { generateBatchUserSchema } from '@/lib/validation/qr.ts';
import { HttpError } from '@/server/errors.ts';
import { authRoute, json, parseBody } from '@/server/http.ts';
import { batchCreationRateLimiter } from '@/server/security/rate-limit.ts';
import { generateDynamicQrBatch } from '@/server/services/qr-codes.ts';

export const POST = authRoute(async ({ request, profile }) => {
  const limit = batchCreationRateLimiter.consume(profile.uid);
  if (!limit.allowed) {
    throw new HttpError(`Batch generation rate limit reached. Retry in ${limit.retryAfterSeconds}s.`, 429);
  }
  const data = await parseBody(request, generateBatchUserSchema, 'Invalid generator input.');
  const created = await generateDynamicQrBatch({ actor: profile, ...data });
  return json(created, 201);
});
