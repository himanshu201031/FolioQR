import { adminUpdateStatusSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { adminUpdateStatus } from '@/server/services/qr-codes.ts';

export const PATCH = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const data = await parseBody(request, adminUpdateStatusSchema, 'Invalid status input.');
  const updated = await adminUpdateStatus({ id, admin: profile, status: data.status, reason: data.reason });
  return json({ qrCode: updated });
});
