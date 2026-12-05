import { createCategorySchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody } from '@/server/http.ts';
import { listCategoriesWithTags, upsertCategoryAdmin } from '@/server/services/smart-hub.ts';

export const GET = adminRoute(async () => json({ categories: await listCategoriesWithTags(true) }));

export const POST = adminRoute(async ({ request, profile }) => {
  const data = await parseBody(request, createCategorySchema, 'Invalid category payload.');
  return json({ category: await upsertCategoryAdmin(profile, data) });
});
