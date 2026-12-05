import { activateQrSchema } from '@/lib/validation/qr.ts';
import { getOptionalProfile } from '@/server/auth.ts';
import { HttpError } from '@/server/errors.ts';
import { clientIp, json, parseBody, publicRoute } from '@/server/http.ts';
import { activationRateLimiter } from '@/server/security/rate-limit.ts';
import { activateQrCode } from '@/server/services/qr-codes.ts';

// First-Time Activation & Atomic Save (Single URL or Smart Hub)
export const POST = publicRoute<{ code: string }>(async ({ request, params }) => {
  const requester = await getOptionalProfile(request);
  const limit = activationRateLimiter.consume(`${clientIp(request)}:${params.code.toUpperCase()}`);
  if (!limit.allowed) {
    throw new HttpError(
      `Too many activation attempts. Please try again in ${limit.retryAfterSeconds} seconds.`,
      429,
      { 'Retry-After': String(limit.retryAfterSeconds) }
    );
  }

  const data = await parseBody(request, activateQrSchema, 'Invalid input.');
  const updated = await activateQrCode({
    publicCode: params.code,
    destinationUrl: data.destinationUrl,
    platform: data.platform ?? null,
    businessName: data.businessName ?? null,
    destinationLabel: data.destinationLabel ?? null,
    activationCode: data.activationCode,
    businessCategory: data.businessCategory,
    branchName: data.branchName ?? null,
    description: data.description ?? null,
    logoUrl: data.logoUrl ?? null,
    hubLinks: data.hubLinks,
    requester: requester ?? undefined,
  });

  return json({ qrCode: updated });
});
