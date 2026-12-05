import { createQrSchema, QR_STATUSES, type QrStatus } from '@/lib/validation/qr.ts';
import { HttpError } from '@/server/errors.ts';
import { authRoute, categoryParam, json, parseBody, parsePositiveInt } from '@/server/http.ts';
import { qrCreationRateLimiter } from '@/server/security/rate-limit.ts';
import { createSingleQrCode, listQrCodes } from '@/server/services/qr-codes.ts';

// QR Codes CRUD & Exports (Ownership Enforced)
export const GET = authRoute(async ({ request, profile }) => {
  const query = request.nextUrl.searchParams;
  const statusParam = query.get('status');
  const status: QrStatus | 'inactive' | undefined =
    statusParam === 'inactive'
      ? 'inactive'
      : statusParam && (QR_STATUSES as readonly string[]).includes(statusParam)
        ? (statusParam as QrStatus)
        : undefined;

  const items = await listQrCodes({
    requester: profile,
    category: categoryParam(request),
    status,
    batchId: parsePositiveInt(query.get('batchId')) ?? undefined,
    search: query.get('search') ?? undefined,
  });
  return json({ qrCodes: items });
});

export const POST = authRoute(async ({ request, profile }) => {
  const limit = qrCreationRateLimiter.consume(profile.uid);
  if (!limit.allowed) {
    throw new HttpError(`QR creation rate limit reached. Retry in ${limit.retryAfterSeconds}s.`, 429);
  }
  const data = await parseBody(request, createQrSchema, 'Invalid QR request.');
  const created = await createSingleQrCode({ actor: profile, ...data });
  return json(created, 201);
});
