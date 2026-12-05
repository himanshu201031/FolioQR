import { updateQrTemplateSelectionSchema } from '@/lib/validation/qr.ts';
import { authRoute, json, parseBody, requireId } from '@/server/http.ts';
import { updateQrTemplateSelection } from '@/server/services/qr-codes.ts';

export const PATCH = authRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid QR code ID.');
  const data = await parseBody(request, updateQrTemplateSelectionSchema, 'Invalid template ID.');
  const updated = await updateQrTemplateSelection({ id, requester: profile, templateId: data.templateId });
  return json({ qrCode: updated });
});
