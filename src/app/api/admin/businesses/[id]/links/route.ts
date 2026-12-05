import { adminBusinessLinksSchema, createBusinessLinkSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { createBusinessLinkAdmin, replaceBusinessLinksAdmin } from '@/server/services/smart-hub.ts';

export const PUT = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  const data = await parseBody(request, adminBusinessLinksSchema, 'Invalid links payload.');
  return json({ links: await replaceBusinessLinksAdmin(profile, id, data.links) });
});

export const POST = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  const data = await parseBody(request, createBusinessLinkSchema, 'Invalid link input.');
  return json({ link: await createBusinessLinkAdmin(profile, id, data) }, 201);
});
