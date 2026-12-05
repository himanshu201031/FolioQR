import { HttpError } from '@/server/errors.ts';
import { authRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { findQrTemplate, isExportableTemplate } from '@/server/print-templates.ts';
import { generateSingleTemplatePdf } from '@/server/services/print-export.ts';
import { getQrByIdForUser } from '@/server/services/qr-codes.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const detail = await getQrByIdForUser(id, profile);
  const tpl = await findQrTemplate(request, detail);
  if (!isExportableTemplate(tpl, profile, detail.qrCode.category)) {
    throw new HttpError('Compatible published print template not found.', 400);
  }

  const pdfBytes = await generateSingleTemplatePdf({
    origin: resolvePublicOrigin(request.headers),
    qr: detail.qrCode,
    template: tpl,
  });
  return fileResponse(pdfBytes, 'application/pdf', {
    filename: `folioqr-${detail.qrCode.publicCode}-${tpl.slug}.pdf`,
  });
});
