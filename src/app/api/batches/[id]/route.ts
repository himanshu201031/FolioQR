import { authRoute, json, requireId } from '@/server/http.ts';
import { getBatchDetailForUser } from '@/server/services/qr-codes.ts';

export const GET = authRoute<{ id: string }>(async ({ params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  return json(await getBatchDetailForUser(id, profile));
});
