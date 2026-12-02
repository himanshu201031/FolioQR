import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { auditLogs, destinationChangeLogs } from '../../db/schema.ts';

const FORBIDDEN_METADATA_KEYS = new Set([
  'password',
  'secret',
  'secretHash',
  'activationCode',
  'activationSecret',
  'token',
  'idToken',
  'authorization',
]);

function sanitizeMetadata(input: Record<string, unknown>): Record<string, unknown> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (FORBIDDEN_METADATA_KEYS.has(key)) {
      continue;
    }
    safe[key] = value;
  }
  return safe;
}

export async function recordAuditLog(params: {
  actorUid: string;
  actorEmail?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid,
      actorEmail: params.actorEmail ?? null,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      metadata: sanitizeMetadata(params.metadata ?? {}),
    });
  } catch (error) {
    console.error('Failed to record audit log:', error);
  }
}

export async function listAuditLogs(limit = 100) {
  try {
    return await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(Math.min(limit, 250));
  } catch (error) {
    console.error('Database query failed in listAuditLogs:', error);
    throw new Error('Failed to load audit logs.', { cause: error });
  }
}

export async function listDestinationChangeLogs(qrCodeId?: number, limit = 50) {
  try {
    if (qrCodeId !== undefined) {
      return await db
        .select()
        .from(destinationChangeLogs)
        .where(eq(destinationChangeLogs.qrCodeId, qrCodeId))
        .orderBy(desc(destinationChangeLogs.createdAt))
        .limit(limit);
    }
    return await db
      .select()
      .from(destinationChangeLogs)
      .orderBy(desc(destinationChangeLogs.createdAt))
      .limit(limit);
  } catch (error) {
    console.error('Database query failed in listDestinationChangeLogs:', error);
    throw new Error('Failed to load destination change history.', { cause: error });
  }
}
