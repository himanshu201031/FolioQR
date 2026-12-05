import { createCategoryTagSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody } from '@/server/http.ts';
import { createCategoryTagAdmin } from '@/server/services/smart-hub.ts';

export const POST = adminRoute(async ({ request, profile }) => {
  const data = await parseBody(request, createCategoryTagSchema, 'Invalid tag payload.');
  return json({ tag: await createCategoryTagAdmin(profile, data) }, 201);
});
