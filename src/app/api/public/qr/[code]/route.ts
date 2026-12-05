import { json, publicRoute } from '@/server/http.ts';
import { getPublicQrByCode } from '@/server/services/qr-codes.ts';

// Public QR Lookup for Setup / Fallback Views
export const GET = publicRoute<{ code: string }>(async ({ params }) => {
  const resolution = await getPublicQrByCode(params.code);
  if (!resolution.found) {
    return json({ found: false, publicCode: resolution.publicCode }, 404);
  }
  return json(
    {
      found: true,
      publicCode: resolution.publicCode,
      category: resolution.category,
      platform: resolution.platform,
      status: resolution.status,
      businessName: resolution.businessName,
      destinationLabel: resolution.destinationLabel,
      hubMode: Boolean(resolution.hubMode),
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
});
