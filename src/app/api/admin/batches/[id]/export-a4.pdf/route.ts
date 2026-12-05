import { HttpError } from '@/server/errors.ts';
import { adminRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { findAdminBatchTemplate, loadAdminBatch } from '@/server/print-templates.ts';
import { generateA4SheetPdf } from '@/server/services/print-export.ts';

export const GET = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  const { batch, items } = await loadAdminBatch(id, profile);
  const tpl = await findAdminBatchTemplate(batch, items);
  if (!tpl) {
    throw new HttpError('No template available for A4 sheet export.', 400);
  }

  const pdfBytes = await generateA4SheetPdf({
    origin: resolvePublicOrigin(request.headers),
    items,
    template: tpl,
  });
  return fileResponse(pdfBytes, 'application/pdf', { filename: `batch-${batch.batchCode}-a4-sheet.pdf` });
});
