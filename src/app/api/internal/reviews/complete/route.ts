import { n8nReviewCallbackSchema } from '@/lib/validation/qr.ts';
import { json, parseBody, publicRoute } from '@/server/http.ts';
import { completeReviewJobFromCallback } from '@/server/services/review-ai.ts';

// Internal Webhook Callback from n8n Review Orchestrator
export const POST = publicRoute(async ({ request }) => {
  const data = await parseBody(request, n8nReviewCallbackSchema, 'Invalid callback payload.');
  const job = await completeReviewJobFromCallback(request.headers.get('authorization') ?? undefined, data);
  return json({ job });
});
