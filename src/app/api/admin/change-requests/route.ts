import { CHANGE_REQUEST_STATUSES, type ChangeRequestStatus } from '@/lib/validation/qr.ts';
import { adminRoute, json } from '@/server/http.ts';
import { listAllChangeRequests } from '@/server/services/change-requests.ts';

// Admin Change Request Queue
export const GET = adminRoute(async ({ request, profile }) => {
  const statusParam = request.nextUrl.searchParams.get('status');
  const statusFilter =
    statusParam && (CHANGE_REQUEST_STATUSES as readonly string[]).includes(statusParam)
      ? (statusParam as ChangeRequestStatus)
      : undefined;
  return json({ requests: await listAllChangeRequests(profile, statusFilter) });
});
