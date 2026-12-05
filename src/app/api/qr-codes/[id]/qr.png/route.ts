import { authRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { getQrByIdForUser } from '@/server/services/qr-codes.ts';
import { buildPermanentQrUrl, generateQrPngBuffer } from '@/server/services/qr-render.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const detail = await getQrByIdForUser(id, profile);
  const permanentUrl = buildPermanentQrUrl(resolvePublicOrigin(request.headers), detail.qrCode.publicCode);
  return fileResponse(await generateQrPngBuffer(permanentUrl, 1024), 'image/png', {
    filename: `qr-${detail.qrCode.publicCode}.png`,
  });
});
