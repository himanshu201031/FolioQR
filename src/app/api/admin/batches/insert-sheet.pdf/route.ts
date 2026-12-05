import { insertSheetPdfSchema } from '@/lib/validation/qr.ts';
import { adminRoute, fileResponse, parseBody, resolvePublicOrigin } from '@/server/http.ts';
import { generateActivationInsertSheetPdf } from '@/server/services/print-export.ts';

export const POST = adminRoute(async ({ request }) => {
  const data = await parseBody(request, insertSheetPdfSchema, 'Invalid insert sheet payload.');
  const pdfBytes = await generateActivationInsertSheetPdf({
    origin: resolvePublicOrigin(request.headers),
    batchCode: data.batchCode,
    items: data.items,
  });
  return fileResponse(pdfBytes, 'application/pdf', {
    filename: `batch-${data.batchCode}-activation-inserts.pdf`,
  });
});
