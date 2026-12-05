import { updateProfileSchema } from '@/lib/validation/qr.ts';
import { authRoute, json, parseBody } from '@/server/http.ts';
import { updateAdminDisplayName, updateUserDisplayName } from '@/server/services/users.ts';

// Current Authenticated Profile
export const GET = authRoute(({ profile }) => json({ profile }));

export const PATCH = authRoute(async ({ request, profile }) => {
  const data = await parseBody(request, updateProfileSchema, 'Invalid profile data.');
  const update = profile.role === 'admin' ? updateAdminDisplayName : updateUserDisplayName;
  const updated = await update(profile.uid, data.displayName);
  return json({ profile: updated });
});
