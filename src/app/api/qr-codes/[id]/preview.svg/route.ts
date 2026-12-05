import { HttpError } from '@/server/errors.ts';
import { authRoute, fileResponse, requireId, resolvePublicOrigin, SVG_CSP } from '@/server/http.ts';
import { findQrTemplate } from '@/server/print-templates.ts';
import { getQrByIdForUser } from '@/server/services/qr-codes.ts';
import { buildPermanentQrUrl, generateTemplateCompositeSvg } from '@/server/services/qr-render.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const detail = await getQrByIdForUser(id, profile);
  const tpl = await findQrTemplate(request, detail);

  if (!tpl || (profile.role !== 'admin' && !tpl.isPublished)) {
    throw new HttpError('No compatible published template found.', 404);
  }
  if (!tpl.compatibleCategories.includes(detail.qrCode.category)) {
    throw new HttpError('Template is not compatible with this QR category.', 400);
  }

  const svg = await generateTemplateCompositeSvg({
    permanentUrl: buildPermanentQrUrl(resolvePublicOrigin(request.headers), detail.qrCode.publicCode),
    publicCode: detail.qrCode.publicCode,
    template: tpl,
    businessName: detail.qrCode.businessName ?? detail.qrCode.destinationLabel,
  });
  return fileResponse(svg, 'image/svg+xml', { headers: { 'Content-Security-Policy': SVG_CSP } });
});
