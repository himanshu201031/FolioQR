import { authRoute, fileResponse, requireId, resolvePublicOrigin } from '@/server/http.ts';
import { generateBatchInventoryCsv } from '@/server/services/print-export.ts';
import { getBatchDetailForUser } from '@/server/services/qr-codes.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  const { batch, items } = await getBatchDetailForUser(id, profile);
  const csv = generateBatchInventoryCsv({
    origin: resolvePublicOrigin(request.headers),
    items,
    batchCode: batch.batchCode,
  });
  return fileResponse(csv, 'text/csv; charset=utf-8', { filename: `batch-${batch.batchCode}-inventory.csv` });
});
