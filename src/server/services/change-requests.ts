import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  destinationChangeLogs,
  destinationChangeRequests,
  qrCodes,
} from '../../db/schema.ts';
import {
  validateDestinationUrl,
  type ChangeRequestStatus,
  type QrCategory,
  type SocialPlatform,
} from '../../lib/validation/qr.ts';
import { recordAuditLog } from './audit.ts';
import { DomainError } from './qr-codes.ts';
import type { UserProfile } from './users.ts';

export type ChangeRequestRow = typeof destinationChangeRequests.$inferSelect;

export interface ChangeRequestWithQr extends ChangeRequestRow {
  publicCode: string;
  category: QrCategory;
  currentDestinationUrl: string | null;
  businessName: string | null;
}

export async function submitDestinationChangeRequest(params: {
  qrCodeId: number;
  requester: UserProfile;
  requestedUrl: string;
  requestedPlatform?: SocialPlatform | null;
  reason: string;
}): Promise<ChangeRequestRow> {
  const rows = await db
    .select()
    .from(qrCodes)
    .where(eq(qrCodes.id, params.qrCodeId))
    .limit(1);

  const qr = rows[0];
  if (!qr) {
    throw new DomainError('QR code not found.', 404);
  }

  if (params.requester.role !== 'admin' && qr.ownerUid !== params.requester.uid) {
    throw new DomainError('You do not have permission to request changes for this QR code.', 403);
  }

  if (qr.status === 'unconfigured') {
    throw new DomainError(
      'This QR code is still unconfigured. Complete its first-time setup instead.',
      400
    );
  }

  const category = qr.category as QrCategory;
  const resolvedPlatform =
    category === 'social_media'
      ? (params.requestedPlatform ?? (qr.platform as SocialPlatform | null) ?? null)
      : null;

  const urlCheck = validateDestinationUrl(params.requestedUrl, category, resolvedPlatform);
  if (!urlCheck.valid || !urlCheck.normalizedUrl) {
    throw new DomainError(urlCheck.error ?? 'Invalid requested destination URL.', 400);
  }

  try {
    const inserted = await db
      .insert(destinationChangeRequests)
      .values({
        qrCodeId: qr.id,
        requesterUid: params.requester.uid,
        requesterEmail: params.requester.email,
        requestedUrl: urlCheck.normalizedUrl,
        requestedPlatform: resolvedPlatform,
        reason: params.reason,
        status: 'pending',
      })
      .returning();

    await recordAuditLog({
      actorUid: params.requester.uid,
      actorEmail: params.requester.email,
      action: 'change_request.create',
      targetType: 'qr_code',
      targetId: qr.publicCode,
      metadata: {
        requestId: inserted[0].id,
        requestedUrl: urlCheck.normalizedUrl,
        reason: params.reason,
      },
    });

    return inserted[0];
  } catch (error) {
    console.error('Failed to submit destination change request:', error);
    throw new DomainError('Unable to submit destination change request.', 500);
  }
}

export async function listChangeRequestsForQr(
  qrCodeId: number,
  requester: UserProfile
): Promise<ChangeRequestRow[]> {
  const rows = await db
    .select()
    .from(qrCodes)
    .where(eq(qrCodes.id, qrCodeId))
    .limit(1);

  const qr = rows[0];
  if (!qr) {
    throw new DomainError('QR code not found.', 404);
  }

  if (requester.role !== 'admin' && qr.ownerUid !== requester.uid) {
    throw new DomainError('Permission denied.', 403);
  }

  return db
    .select()
    .from(destinationChangeRequests)
    .where(eq(destinationChangeRequests.qrCodeId, qrCodeId))
    .orderBy(desc(destinationChangeRequests.createdAt))
    .limit(25);
}

export async function listAllChangeRequests(
  admin: UserProfile,
  statusFilter?: ChangeRequestStatus
): Promise<ChangeRequestWithQr[]> {
  if (admin.role !== 'admin') {
    throw new DomainError('Administrator privileges required.', 403);
  }

  const query = db
    .select({
      request: destinationChangeRequests,
      publicCode: qrCodes.publicCode,
      category: qrCodes.category,
      currentDestinationUrl: qrCodes.destinationUrl,
      businessName: qrCodes.businessName,
    })
    .from(destinationChangeRequests)
    .innerJoin(qrCodes, eq(destinationChangeRequests.qrCodeId, qrCodes.id));

  const rows = statusFilter
    ? await query
        .where(eq(destinationChangeRequests.status, statusFilter))
        .orderBy(desc(destinationChangeRequests.createdAt))
        .limit(150)
    : await query.orderBy(desc(destinationChangeRequests.createdAt)).limit(150);

  return rows.map((r) => ({
    ...r.request,
    publicCode: r.publicCode,
    category: r.category as QrCategory,
    currentDestinationUrl: r.currentDestinationUrl,
    businessName: r.businessName,
  }));
}

export async function reviewChangeRequest(params: {
  requestId: number;
  admin: UserProfile;
  decision: 'approved' | 'rejected';
  adminNote?: string;
}): Promise<ChangeRequestRow> {
  if (params.admin.role !== 'admin') {
    throw new DomainError('Only the Super Admin can approve or reject destination change requests.', 403);
  }

  const existingRows = await db
    .select()
    .from(destinationChangeRequests)
    .where(eq(destinationChangeRequests.id, params.requestId))
    .limit(1);

  const reqRow = existingRows[0];
  if (!reqRow) {
    throw new DomainError('Change request not found.', 404);
  }
  if (reqRow.status !== 'pending') {
    throw new DomainError(`This change request has already been ${reqRow.status}.`, 409);
  }

  const qrRows = await db
    .select()
    .from(qrCodes)
    .where(eq(qrCodes.id, reqRow.qrCodeId))
    .limit(1);
  const qr = qrRows[0];
  if (!qr) {
    throw new DomainError('Associated QR code no longer exists.', 404);
  }

  if (params.decision === 'approved') {
    const check = validateDestinationUrl(
      reqRow.requestedUrl,
      qr.category as QrCategory,
      (reqRow.requestedPlatform as SocialPlatform | null) ?? null
    );
    if (!check.valid || !check.normalizedUrl) {
      throw new DomainError(check.error ?? 'Requested URL failed validation.', 400);
    }
  }

  const reviewed = await db.transaction(async (tx) => {
    const updatedReq = await tx
      .update(destinationChangeRequests)
      .set({
        status: params.decision,
        adminNote: params.adminNote?.trim() || null,
        reviewedByUid: params.admin.uid,
        reviewedAt: new Date(),
      })
      .where(
        and(
          eq(destinationChangeRequests.id, reqRow.id),
          eq(destinationChangeRequests.status, 'pending')
        )
      )
      .returning();

    if (updatedReq.length === 0) {
      throw new DomainError('This change request has already been reviewed.', 409);
    }

    if (params.decision === 'approved') {
      const nextStatus = qr.status === 'unconfigured' ? 'active' : qr.status;
      await tx
        .update(qrCodes)
        .set({
          destinationUrl: reqRow.requestedUrl,
          platform: reqRow.requestedPlatform ?? qr.platform,
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(qrCodes.id, qr.id));

      const auditReason = params.adminNote?.trim()
        ? `Approved customer request: ${reqRow.reason} (${params.adminNote.trim()})`
        : `Approved customer request: ${reqRow.reason}`;

      await tx.insert(destinationChangeLogs).values({
        qrCodeId: qr.id,
        changedByUid: params.admin.uid,
        oldDestinationUrl: qr.destinationUrl,
        newDestinationUrl: reqRow.requestedUrl,
        reason: auditReason,
      });
    }

    return updatedReq[0];
  });

  await recordAuditLog({
    actorUid: params.admin.uid,
    actorEmail: params.admin.email,
    action: `change_request.${params.decision}`,
    targetType: 'qr_code',
    targetId: qr.publicCode,
    metadata: {
      requestId: reqRow.id,
      requestedUrl: reqRow.requestedUrl,
      adminNote: params.adminNote ?? null,
    },
  });

  return reviewed;
}
