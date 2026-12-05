import { insertSheetPdfSchema } from '@/lib/validation/qr.ts';
import { authRoute, fileResponse, parseBody, resolvePublicOrigin } from '@/server/http.ts';
import { generateActivationInsertSheetPdf } from '@/server/services/print-export.ts';
import { verifyQrCodesOwnership } from '@/server/services/qr-codes.ts';

export const POST = authRoute(async ({ request, profile }) => {
  const data = await parseBody(request, insertSheetPdfSchema, 'Invalid insert sheet payload.');
  await verifyQrCodesOwnership(
    data.items.map((item) => item.publicCode),
    profile
  );
  const pdfBytes = await generateActivationInsertSheetPdf({
    origin: resolvePublicOrigin(request.headers),
    batchCode: data.batchCode,
    items: data.items,
  });
  return fileResponse(pdfBytes, 'application/pdf', {
    filename: `batch-${data.batchCode}-activation-inserts.pdf`,
  });
});
