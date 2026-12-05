import { createBatchSchema } from '@/lib/validation/qr.ts';
import { HttpError } from '@/server/errors.ts';
import { adminRoute, json, parseBody } from '@/server/http.ts';
import { batchCreationRateLimiter } from '@/server/security/rate-limit.ts';
import { createBatchQrCodes, listBatchesForAdmin } from '@/server/services/qr-codes.ts';

export const GET = adminRoute(async () => json({ batches: await listBatchesForAdmin() }));

export const POST = adminRoute(async ({ request, profile }) => {
  const limit = batchCreationRateLimiter.consume(profile.uid);
  if (!limit.allowed) {
    throw new HttpError(`Batch generation rate limit reached. Retry in ${limit.retryAfterSeconds}s.`, 429);
  }
  const data = await parseBody(request, createBatchSchema, 'Invalid batch payload.');
  return json(await createBatchQrCodes({ actor: profile, ...data }), 201);
});
