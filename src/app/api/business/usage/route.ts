import { authRoute, json } from '@/server/http.ts';
import { getBusinessForOwner } from '@/server/services/smart-hub.ts';

export const GET = authRoute(async ({ profile }) => {
  const ownerData = await getBusinessForOwner(profile.uid);
  return json({ usage: ownerData?.usage ?? null });
});
