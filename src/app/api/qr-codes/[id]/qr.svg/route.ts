import { authRoute, fileResponse, requireId, resolvePublicOrigin, SVG_CSP } from '@/server/http.ts';
import { getQrByIdForUser } from '@/server/services/qr-codes.ts';
import { buildPermanentQrUrl, generateQrSvg } from '@/server/services/qr-render.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const detail = await getQrByIdForUser(id, profile);
  const permanentUrl = buildPermanentQrUrl(resolvePublicOrigin(request.headers), detail.qrCode.publicCode);
  return fileResponse(await generateQrSvg(permanentUrl), 'image/svg+xml', {
    filename: `qr-${detail.qrCode.publicCode}.svg`,
    headers: { 'Content-Security-Policy': SVG_CSP },
  });
});
