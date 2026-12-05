import { adminRoute, json } from '@/server/http.ts';
import { listDestinationChangeLogs } from '@/server/services/audit.ts';
import { getAdminOverviewStats } from '@/server/services/qr-codes.ts';

// ==================== SUPER ADMIN ROUTES ====================
export const GET = adminRoute(async () => {
  const stats = await getAdminOverviewStats();
  const recentChanges = await listDestinationChangeLogs(undefined, 10);
  return json({ ...stats, recentChanges });
});
