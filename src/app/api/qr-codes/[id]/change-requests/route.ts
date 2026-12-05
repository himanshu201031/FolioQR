import { createChangeRequestSchema } from '@/lib/validation/qr.ts';
import { authRoute, json, parseBody, requireId } from '@/server/http.ts';
import { listChangeRequestsForQr, submitDestinationChangeRequest } from '@/server/services/change-requests.ts';

export const GET = authRoute<{ id: string }>(async ({ params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  return json({ requests: await listChangeRequestsForQr(id, profile) });
});

export const POST = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const data = await parseBody(request, createChangeRequestSchema, 'Invalid change request.');
  const created = await submitDestinationChangeRequest({ qrCodeId: id, requester: profile, ...data });
  return json({ request: created }, 201);
});
