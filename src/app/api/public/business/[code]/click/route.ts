import { hubClickEventSchema } from '@/lib/validation/qr.ts';
import { clientIp, json, parseBody, publicRoute } from '@/server/http.ts';
import { recordPublicHubLinkClick } from '@/server/services/smart-hub.ts';

// Public Smart Hub Destination Button Click Tracking
export const POST = publicRoute<{ code: string }>(async ({ request, params }) => {
  const data = await parseBody(request, hubClickEventSchema, 'Invalid click event.');
  const result = await recordPublicHubLinkClick({
    code: params.code,
    linkId: data.linkId,
    userAgent: request.headers.get('user-agent') ?? undefined,
    clientIp: clientIp(request),
  });
  return json(result);
});
