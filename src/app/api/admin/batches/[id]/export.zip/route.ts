import { HttpError } from '@/server/errors.ts';
import { adminRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { findAdminBatchTemplate, loadAdminBatch } from '@/server/print-templates.ts';
import { generateBatchZipBuffer } from '@/server/services/print-export.ts';

export const GET = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  const { batch, items } = await loadAdminBatch(id, profile);
  if (items.length === 0) {
    throw new HttpError('No QR codes found in this batch.', 404);
  }
  const tpl = await findAdminBatchTemplate(batch, items);
  if (!tpl) {
    throw new HttpError('No template available for batch export.', 400);
  }

  const zipBuf = await generateBatchZipBuffer({
    origin: resolvePublicOrigin(request.headers),
    items,
    template: tpl,
    batchCode: batch.batchCode,
  });
  return fileResponse(zipBuf, 'application/zip', { filename: `batch-${batch.batchCode}.zip` });
});
