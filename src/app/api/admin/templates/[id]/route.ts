import { updateTemplateSchema } from '@/lib/validation/qr.ts';
import { HttpError } from '@/server/errors.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { updateTemplate } from '@/server/services/templates.ts';

export const PATCH = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid template ID.');
  const data = await parseBody(request, updateTemplateSchema, 'Invalid template update.');
  const updated = await updateTemplate(id, data, profile.uid, profile.email);
  if (!updated) {
    throw new HttpError('Template not found.', 404);
  }
  return json({ template: updated });
});
