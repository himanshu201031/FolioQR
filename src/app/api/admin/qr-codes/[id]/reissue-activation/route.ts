import { adminRoute, json, requireId } from '@/server/http.ts';
import { adminReissueActivationCredential } from '@/server/services/qr-codes.ts';

export const POST = adminRoute<{ id: string }>(async ({ params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  return json(await adminReissueActivationCredential({ id, admin: profile }));
});
