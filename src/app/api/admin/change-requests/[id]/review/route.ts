import { reviewChangeRequestSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { reviewChangeRequest } from '@/server/services/change-requests.ts';

export const POST = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid request ID.');
  const data = await parseBody(request, reviewChangeRequestSchema, 'Invalid review payload.');
  return json({ request: await reviewChangeRequest({ requestId: id, admin: profile, ...data }) });
});
