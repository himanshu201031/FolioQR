import { adminRoute, daysParam, json } from '@/server/http.ts';
import { getAnalyticsSummary } from '@/server/services/analytics.ts';

// Admin Analytics
export const GET = adminRoute(async ({ request }) =>
  json(await getAnalyticsSummary({ scope: 'admin', days: daysParam(request) }))
);
