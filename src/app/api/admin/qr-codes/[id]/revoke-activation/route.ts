import { adminRoute, json, requireId } from '@/server/http.ts';
import { adminRevokeActivationCredentials } from '@/server/services/qr-codes.ts';

export const POST = adminRoute<{ id: string }>(async ({ params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  await adminRevokeActivationCredentials({ id, admin: profile });
  return json({ revoked: true });
});
