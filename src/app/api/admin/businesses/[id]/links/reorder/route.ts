import { reorderBusinessLinksSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { reorderBusinessLinksAdmin } from '@/server/services/smart-hub.ts';

export const PUT = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  const data = await parseBody(request, reorderBusinessLinksSchema, 'Invalid reorder payload.');
  return json({ links: await reorderBusinessLinksAdmin(profile, id, data.linkIds) });
});
