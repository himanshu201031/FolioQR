import { adminPatchBusinessSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody, requireId } from '@/server/http.ts';
import { adminCreateOrUpdateBusiness, getBusinessAdminDetail } from '@/server/services/smart-hub.ts';

export const GET = adminRoute<{ id: string }>(async ({ params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  return json(await getBusinessAdminDetail(profile, id));
});

export const PATCH = adminRoute<{ id: string }>(async ({ request, params, profile }) => {
  const id = requireId(params.id, 'Invalid business ID.');
  const data = await parseBody(request, adminPatchBusinessSchema, 'Invalid business update.');
  return json({ business: await adminCreateOrUpdateBusiness(profile, id, data) });
});
