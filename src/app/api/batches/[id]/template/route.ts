import { updateBatchTemplateSchema } from '@/lib/validation/qr.ts';
import { authRoute, json, parseBody, requireId } from '@/server/http.ts';
import { updateBatchTemplateForUser } from '@/server/services/qr-codes.ts';

export const PATCH = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid batch ID.');
  const data = await parseBody(request, updateBatchTemplateSchema, 'Invalid template ID.');
  const result = await updateBatchTemplateForUser({
    batchId: id,
    requester: profile,
    templateId: data.templateId,
  });
  return json(result);
});
