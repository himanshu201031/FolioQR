import { HttpError } from '@/server/errors.ts';
import { authRoute, fileResponse, parsePositiveInt, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { findQrTemplate, isExportableTemplate } from '@/server/print-templates.ts';
import { generateA4SheetPdf } from '@/server/services/print-export.ts';
import { getQrByIdForUser } from '@/server/services/qr-codes.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const detail = await getQrByIdForUser(id, profile);
  const tpl = await findQrTemplate(request, detail);
  if (!isExportableTemplate(tpl, profile, detail.qrCode.category)) {
    throw new HttpError('Compatible published print template not found.', 400);
  }

  const copiesParam = parsePositiveInt(request.nextUrl.searchParams.get('copies') ?? '6') ?? 6;
  const copies = Math.min(12, Math.max(1, copiesParam));

  const pdfBytes = await generateA4SheetPdf({
    origin: resolvePublicOrigin(request.headers),
    items: Array.from({ length: copies }, () => detail.qrCode),
    template: tpl,
  });
  return fileResponse(pdfBytes, 'application/pdf', {
    filename: `folioqr-${detail.qrCode.publicCode}-a4-sheet.pdf`,
  });
});
