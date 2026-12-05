import { adminAssignQrSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { adminAssignOwner } from '@/server/services/qr-codes.ts';

export const PATCH = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const data = await parseBody(request, adminAssignQrSchema, 'Invalid owner input.');
  return json({ qrCode: await adminAssignOwner({ id, admin: profile, ownerUid: data.ownerUid }) });
});
