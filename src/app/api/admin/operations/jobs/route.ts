import { adminRoute, json } from '@/server/http.ts';
import { getAdminAiOperationsOverview } from '@/server/services/review-ai.ts';

export const GET = adminRoute(async ({ profile }) => json(await getAdminAiOperationsOverview(profile)));
