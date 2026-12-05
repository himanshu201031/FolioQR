import { json, publicRoute } from '@/server/http.ts';
import { getReviewJobStatus } from '@/server/services/review-ai.ts';

export const GET = publicRoute<{ jobUuid: string }>(async ({ params }) => {
  const job = await getReviewJobStatus(params.jobUuid);
  return json({ job }, 200, { 'Cache-Control': 'no-store' });
});
