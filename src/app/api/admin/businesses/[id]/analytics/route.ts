import { adminRoute, daysParam, json, requireId } from '@/server/http.ts';
import { getBusinessHubAnalytics } from '@/server/services/smart-hub.ts';

export const GET = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  return json(await getBusinessHubAnalytics(profile, id, daysParam(request)));
});
