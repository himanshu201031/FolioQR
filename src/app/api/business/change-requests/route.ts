import { z } from 'zod';
import { createChangeRequestSchema } from '@/lib/validation/qr.ts';
import { authRoute, json, parseBody } from '@/server/http.ts';
import { submitDestinationChangeRequest } from '@/server/services/change-requests.ts';

const bodySchema = createChangeRequestSchema.extend({
  qrCodeId: z.number().int().positive(),
});

export const POST = authRoute(async ({ request, profile }) => {
  const data = await parseBody(request, bodySchema, 'Invalid change request.');
  const created = await submitDestinationChangeRequest({
    qrCodeId: data.qrCodeId,
    requester: profile,
    requestedUrl: data.requestedUrl,
    requestedPlatform: data.requestedPlatform ?? null,
    reason: data.reason,
  });
  return json({ request: created }, 201);
});
