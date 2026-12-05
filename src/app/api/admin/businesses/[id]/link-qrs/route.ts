import { z } from 'zod';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { linkQrCodesToBusinessAdmin } from '@/server/services/smart-hub.ts';

const bodySchema = z.object({
  qrCodeIds: z.array(z.number().int().positive()).min(1).max(100),
  hubMode: z.boolean().default(true),
});

export const POST = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  const data = await parseBody(request, bodySchema, 'Invalid QR link payload.');
  const updated = await linkQrCodesToBusinessAdmin(profile, id, data.qrCodeIds, data.hubMode);
  return json({ qrCodes: updated });
});
