import { upsertBusinessSchema } from '@/lib/validation/qr.ts';
import { adminRoute, json, parseBody } from '@/server/http.ts';
import { adminCreateOrUpdateBusiness, listAllBusinessesAdmin } from '@/server/services/smart-hub.ts';

// ==================== SUPER ADMIN SMART HUB, CATEGORIES & AI OPS ====================
export const GET = adminRoute(async () => json({ businesses: await listAllBusinessesAdmin() }));

export const POST = adminRoute(async ({ request, profile }) => {
  const data = await parseBody(request, upsertBusinessSchema, 'Invalid business input.');
  return json({ business: await adminCreateOrUpdateBusiness(profile, null, data) }, 201);
});
