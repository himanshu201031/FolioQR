import { z } from 'zod';
import { QR_CATEGORIES } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { buildPermanentQrUrl } from '@/server/services/qr-render.ts';
import { generateQrForBusinessAdmin } from '@/server/services/smart-hub.ts';

const bodySchema = z.object({
  category: z.enum(QR_CATEGORIES).optional(),
  destinationLabel: z.string().trim().max(120).nullable().optional(),
});

export const POST = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  const data = await parseBody(request, bodySchema, 'Invalid QR options.');
  const qrCode = await generateQrForBusinessAdmin(profile, id, data);
  return json(
    {
      qrCode,
      permanentUrl: buildPermanentQrUrl(resolvePublicOrigin(request.headers), qrCode.publicCode),
    },
    201
  );
});
