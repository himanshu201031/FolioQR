import { json, publicRoute } from '@/server/http.ts';
import { getPublicSmartHubByCode } from '@/server/services/smart-hub.ts';

// Public Smart Hub & Review Assistant Metadata Lookup
export const GET = publicRoute<{ code: string }>(async ({ params }) => {
  const hub = await getPublicSmartHubByCode(params.code);
  const status = !hub.found
    ? 404
    : hub.status === 'active'
      ? 200
      : hub.status === 'unconfigured' || hub.status === 'unclaimed'
        ? 409
        : 410;
  return json(hub, status, { 'Cache-Control': 'no-store' });
});
