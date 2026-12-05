import { adminRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { loadAdminBatch } from '@/server/print-templates.ts';
import { generateBatchInventoryCsv } from '@/server/services/print-export.ts';

export const GET = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  const { batch, items } = await loadAdminBatch(id, profile);
  const csv = generateBatchInventoryCsv({
    origin: resolvePublicOrigin(request.headers),
    items,
    batchCode: batch.batchCode,
  });
  return fileResponse(csv, 'text/csv; charset=utf-8', { filename: `batch-${batch.batchCode}-inventory.csv` });
});
