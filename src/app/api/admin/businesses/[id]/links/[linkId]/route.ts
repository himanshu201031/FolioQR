import { updateBusinessLinkSchema } from '@/lib/validation/qr.ts';
import { HttpError } from '@/server/errors.ts';
import { adminRoute, json, parseBody, parsePositiveInt } from '@/server/http.ts';
import { deleteBusinessLinkAdmin, updateBusinessLinkAdmin } from '@/server/services/smart-hub.ts';

type Params = { id: string; linkId: string };

function requireIds(params: Params): { id: number; linkId: number } {
  const id = parsePositiveInt(params.id);
  const linkId = parsePositiveInt(params.linkId);
  if (!id || !linkId) throw new HttpError('Invalid business or link ID.', 400);
  return { id, linkId };
}

export const PATCH = adminRoute<Params>(async ({ request, params, profile }) => {
  const { id, linkId } = requireIds(params);
  const data = await parseBody(request, updateBusinessLinkSchema, 'Invalid link update.');
  return json({ link: await updateBusinessLinkAdmin(profile, id, linkId, data) });
});

export const DELETE = adminRoute<Params>(async ({ params, profile }) => {
  const { id, linkId } = requireIds(params);
  return json(await deleteBusinessLinkAdmin(profile, id, linkId));
});
