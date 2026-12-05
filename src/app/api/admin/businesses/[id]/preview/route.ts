import { adminRoute, json, requireId } from '@/server/http.ts';
import { getBusinessAdminPreview } from '@/server/services/smart-hub.ts';

export const GET = adminRoute<{ id: string }>(async ({ params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  return json(await getBusinessAdminPreview(profile, id), 200, { 'Cache-Control': 'no-store' });
});
