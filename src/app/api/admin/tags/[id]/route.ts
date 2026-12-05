import { updateCategoryTagSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { updateCategoryTagAdmin } from '@/server/services/smart-hub.ts';

export const PATCH = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid tag ID.');
  const data = await parseBody(request, updateCategoryTagSchema, 'Invalid tag update.');
  return json({ tag: await updateCategoryTagAdmin(profile, id, data) });
});
