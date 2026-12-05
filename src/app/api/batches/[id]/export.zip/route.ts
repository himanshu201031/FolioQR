import { HttpError } from '@/server/errors.ts';
import { authRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { findBatchTemplate, isExportableTemplate } from '@/server/print-templates.ts';
import { generateBatchZipBuffer } from '@/server/services/print-export.ts';
import { getBatchDetailForUser } from '@/server/services/qr-codes.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  const { batch, items } = await getBatchDetailForUser(id, profile);
  if (items.length === 0) {
    throw new HttpError('No QR codes found in this batch.', 404);
  }
  const tpl = await findBatchTemplate(request, batch, items);
  if (!isExportableTemplate(tpl, profile, batch.category)) {
    throw new HttpError('No compatible published print template found for export.', 400);
  }

  const zipBuf = await generateBatchZipBuffer({
    origin: resolvePublicOrigin(request.headers),
    items,
    template: tpl,
    batchCode: batch.batchCode,
  });
  return fileResponse(zipBuf, 'application/zip', { filename: `batch-${batch.batchCode}.zip` });
});
