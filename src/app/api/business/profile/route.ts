import { upsertBusinessSchema } from '@/lib/validation/qr.ts';
import { authRoute, json, parseBody } from '@/server/http.ts';
import {
  getBusinessForOwner,
  listCategoriesWithTags,
  upsertBusinessForOwner,
} from '@/server/services/smart-hub.ts';

// ==================== BUSINESS OWNER WORKSPACE ROUTES ====================
export const GET = authRoute(async ({ profile }) => {
  const [ownerData, categories] = await Promise.all([
    getBusinessForOwner(profile.uid),
    listCategoriesWithTags(false),
  ]);
  return json({
    business: ownerData?.business ?? null,
    links: ownerData?.links ?? [],
    usage: ownerData?.usage ?? null,
    qrCodes: ownerData?.qrCodes ?? [],
    categories,
  });
});

export const PUT = authRoute(async ({ request, profile }) => {
  const data = await parseBody(request, upsertBusinessSchema, 'Invalid business profile.');
  return json({ business: await upsertBusinessForOwner(profile, data) });
});
