import { adminUpdateDestinationSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { adminUpdateDestination } from '@/server/services/qr-codes.ts';

export const PATCH = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const data = await parseBody(request, adminUpdateDestinationSchema, 'Invalid update input.');
  return json({ qrCode: await adminUpdateDestination({ id, admin: profile, ...data }) });
});
