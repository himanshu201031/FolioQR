import { HttpError } from '@/server/errors.ts';
import { authRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { findBatchTemplate, isExportableTemplate } from '@/server/print-templates.ts';
import { generateA4SheetPdf } from '@/server/services/print-export.ts';
import { getBatchDetailForUser } from '@/server/services/qr-codes.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  const { batch, items } = await getBatchDetailForUser(id, profile);
  if (items.length === 0) {
    throw new HttpError('No QR codes found in this batch.', 404);
  }
  const tpl = await findBatchTemplate(request, batch, items);
  if (!isExportableTemplate(tpl, profile, batch.category)) {
    throw new HttpError('No compatible published print template found for A4 sheet.', 400);
  }

  const pdfBytes = await generateA4SheetPdf({
    origin: resolvePublicOrigin(request.headers),
    items,
    template: tpl,
  });
  return fileResponse(pdfBytes, 'application/pdf', { filename: `batch-${batch.batchCode}-a4-sheet.pdf` });
});
