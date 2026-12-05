import { adminRoute, json } from '@/server/http.ts';
import { listAuditLogs, listDestinationChangeLogs } from '@/server/services/audit.ts';

export const GET = adminRoute(async () => {
  const [auditLogs, destinationChanges] = await Promise.all([
    listAuditLogs(100),
    listDestinationChangeLogs(undefined, 100),
  ]);
  return json({ auditLogs, destinationChanges });
});
