import { generateReviewSchema } from '@/lib/validation/qr.ts';
import { clientIp, json, parseBody, publicRoute } from '@/server/http.ts';
import { createAndDispatchReviewJob } from '@/server/services/review-ai.ts';

// Public Star-Rating AI Review Assistant Job Endpoints
export const POST = publicRoute(async ({ request }) => {
  const data = await parseBody(request, generateReviewSchema, 'Invalid review input.');
  const job = await createAndDispatchReviewJob({ ...data, clientIp: clientIp(request) });
  return json(
    {
      job: {
        jobUuid: job.jobUuid,
        status: job.status,
        assistantStatus: job.assistantStatus,
        reviewDraft: job.reviewDraft,
        followUpQuestion: job.followUpQuestion,
        errorCode: job.errorCode,
        promptTemplateKey: job.promptTemplateKey,
        promptTemplateVersion: job.promptTemplateVersion,
      },
    },
    202
  );
});
