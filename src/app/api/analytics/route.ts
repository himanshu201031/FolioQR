import { authRoute, daysParam, json } from '@/server/http.ts';
import { getAnalyticsSummary } from '@/server/services/analytics.ts';

// Customer Analytics
export const GET = authRoute(async ({ request, profile }) =>
  json(await getAnalyticsSummary({ scope: 'customer', uid: profile.uid, days: daysParam(request) }))
);
