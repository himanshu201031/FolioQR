import { authRoute, json, parsePositiveInt, resolvePublicOrigin } from '@/server/http.ts';
import { getQrByIdForUser } from '@/server/services/qr-codes.ts';
import { buildPermanentQrUrl } from '@/server/services/qr-render.ts';

export const GET = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const detail = await getQrByIdForUser(parsePositiveInt(params.id) ?? params.id, profile);
  return json({
    ...detail,
    permanentUrl: buildPermanentQrUrl(resolvePublicOrigin(request.headers), detail.qrCode.publicCode),
  });
});
