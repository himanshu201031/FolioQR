import { authRoute, daysParam, json } from '@/server/http.ts';
import { getBusinessHubAnalytics } from '@/server/services/smart-hub.ts';

export const GET = authRoute(async ({ request, profile }) =>
  json(await getBusinessHubAnalytics(profile, null, daysParam(request)))
);
