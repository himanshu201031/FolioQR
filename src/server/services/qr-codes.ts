import { and, count, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  activationCredentials,
  businesses,
  businessLinks,
  destinationChangeLogs,
  qrBatches,
  qrCodes,
  qrScanEvents,
  users,
} from '../../db/schema.ts';
import {
  validateBusinessLogoInput,
  validateDestinationUrl,
  validateHubLinkUrl,
  type BusinessCategorySlug,
  type HubLinkType,
  type QrCategory,
  type QrStatus,
  type SocialPlatform,
} from '../../lib/validation/qr.ts';
import {
  formatSecretHint,
  generateActivationSecret,
  generateBatchCode,
  generatePublicCode,
  hashActivationSecret,
  verifyActivationSecret,
} from '../security/crypto.ts';
import { recordAuditLog } from './audit.ts';
import { getDefaultTemplateForCategory, getTemplateById } from './templates.ts';
import type { UserProfile } from './users.ts';

export class DomainError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number
  ) {
    super(message);
  }
}

export type QrCodeRow = typeof qrCodes.$inferSelect;
export type QrBatchRow = typeof qrBatches.$inferSelect;

export interface PublicQrResolution {
  found: boolean;
  publicCode: string;
  category?: QrCategory;
  platform?: SocialPlatform | null;
  status?: QrStatus;
  destinationUrl?: string | null;
  businessName?: string | null;
  destinationLabel?: string | null;
  hubMode?: boolean;
  businessId?: number | null;
}

async function generateUniquePublicCode(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generatePublicCode(8);
    const existing = await tx
      .select({ id: qrCodes.id })
      .from(qrCodes)
      .where(eq(qrCodes.publicCode, candidate))
      .limit(1);
    if (existing.length === 0) {
      return candidate;
    }
  }
  throw new DomainError('Unable to allocate unique QR public code. Please retry.', 500);
}

export async function createSingleQrCode(params: {
  actor: UserProfile;
  category: QrCategory;
  platform?: SocialPlatform | null;
  ownerUid?: string | null;
  businessId?: number | null;
  hubMode?: boolean;
  templateId?: number | null;
  businessName?: string | null;
  destinationLabel?: string | null;
  destinationUrl?: string | null;
}): Promise<{ qrCode: QrCodeRow; oneTimeActivationSecret: string | null }> {
  const { actor, category } = params;
  const isAdmin = actor.role === 'admin';

  // Customers may only create QR codes owned by themselves
  const ownerUid = isAdmin ? (params.ownerUid ?? null) : actor.uid;

  let resolvedBusinessId: number | null = params.businessId ?? null;
  if (resolvedBusinessId !== null) {
    const [biz] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, resolvedBusinessId))
      .limit(1);
    if (!biz || (!isAdmin && biz.ownerUid !== actor.uid)) {
      throw new DomainError('Selected business profile is unavailable.', 403);
    }
  }

  let resolvedTemplateId = params.templateId ?? null;
  if (resolvedTemplateId !== null) {
    const tpl = await getTemplateById(resolvedTemplateId);
    if (!tpl || (!isAdmin && !tpl.isPublished) || !tpl.compatibleCategories.includes(category)) {
      throw new DomainError('Selected template is incompatible with this QR category.', 400);
    }
  } else {
    const defaultTpl = await getDefaultTemplateForCategory(category);
    resolvedTemplateId = defaultTpl?.id ?? null;
  }

  let validatedUrl: string | null = null;
  if (params.destinationUrl && params.destinationUrl.trim().length > 0) {
    const check = validateDestinationUrl(params.destinationUrl, category, params.platform ?? null);
    if (!check.valid || !check.normalizedUrl) {
      throw new DomainError(check.error ?? 'Invalid destination URL.', 400);
    }
    validatedUrl = check.normalizedUrl;
  }

  const hubMode = Boolean(params.hubMode || resolvedBusinessId !== null);
  const initialStatus: QrStatus = validatedUrl || resolvedBusinessId ? 'active' : 'unconfigured';
  const rawActivationSecret = initialStatus === 'unconfigured' ? generateActivationSecret() : null;

  try {
    const created = await db.transaction(async (tx) => {
      const publicCode = await generateUniquePublicCode(tx);

      const inserted = await tx
        .insert(qrCodes)
        .values({
          publicCode,
          category,
          platform: category === 'social_media' ? (params.platform ?? 'instagram') : null,
          ownerUid,
          businessId: resolvedBusinessId,
          hubMode,
          createdByUid: actor.uid,
          templateId: resolvedTemplateId,
          status: initialStatus,
          destinationUrl: validatedUrl,
          destinationLabel: params.destinationLabel ?? null,
          businessName: params.businessName ?? null,
          configuredByUid: validatedUrl || resolvedBusinessId ? actor.uid : null,
          configuredAt: validatedUrl || resolvedBusinessId ? new Date() : null,
        })
        .returning();

      const row = inserted[0];

      if (rawActivationSecret) {
        await tx.insert(activationCredentials).values({
          qrCodeId: row.id,
          secretHash: hashActivationSecret(rawActivationSecret),
          hint: formatSecretHint(rawActivationSecret),
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        });
      }

      return row;
    });

    await recordAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'qr.create',
      targetType: 'qr_code',
      targetId: created.publicCode,
      metadata: {
        category: created.category,
        status: created.status,
        ownerUid: created.ownerUid,
      },
    });

    return { qrCode: created, oneTimeActivationSecret: rawActivationSecret };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Database error in createSingleQrCode:', error);
    throw new DomainError('Failed to create QR code.', 500);
  }
}

async function executeBatchGeneration(params: {
  actor: UserProfile;
  name: string;
  category: QrCategory;
  platform?: SocialPlatform | null;
  quantity: number;
  orderReference?: string | null;
  ownerUid: string | null;
  businessId?: number | null;
  hubMode?: boolean;
  templateId?: number | null;
  businessName?: string | null;
  destinationLabel?: string | null;
  destinationUrl?: string | null;
}): Promise<{
  batch: QrBatchRow;
  items: Array<{ qrCode: QrCodeRow; oneTimeActivationSecret: string | null }>;
}> {
  const isAdmin = params.actor.role === 'admin';

  let resolvedBusinessId: number | null = params.businessId ?? null;
  if (resolvedBusinessId !== null) {
    const [biz] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, resolvedBusinessId))
      .limit(1);
    if (!biz || (!isAdmin && biz.ownerUid !== params.actor.uid)) {
      throw new DomainError('Selected business profile is unavailable.', 403);
    }
  }

  let resolvedTemplateId = params.templateId ?? null;
  if (resolvedTemplateId !== null) {
    const tpl = await getTemplateById(resolvedTemplateId);
    if (!tpl || (!isAdmin && !tpl.isPublished) || !tpl.compatibleCategories.includes(params.category)) {
      throw new DomainError('Selected template is incompatible with batch category.', 400);
    }
  } else {
    const defaultTpl = await getDefaultTemplateForCategory(params.category);
    resolvedTemplateId = defaultTpl?.id ?? null;
  }

  let validatedUrl: string | null = null;
  if (params.destinationUrl && params.destinationUrl.trim().length > 0) {
    const check = validateDestinationUrl(
      params.destinationUrl,
      params.category,
      params.platform ?? null
    );
    if (!check.valid || !check.normalizedUrl) {
      throw new DomainError(check.error ?? 'Invalid destination URL.', 400);
    }
    validatedUrl = check.normalizedUrl;
  }

  const hubMode = Boolean(params.hubMode || resolvedBusinessId !== null);
  const initialStatus: QrStatus = validatedUrl || resolvedBusinessId ? 'active' : 'unconfigured';

  try {
    const result = await db.transaction(async (tx) => {
      const batchCode = generateBatchCode();
      const insertedBatch = await tx
        .insert(qrBatches)
        .values({
          batchCode,
          name: params.name,
          category: params.category,
          orderReference: params.orderReference ?? null,
          quantityRequested: params.quantity,
          quantityCreated: params.quantity,
          createdByUid: params.actor.uid,
        })
        .returning();

      const batch = insertedBatch[0];
      const items: Array<{ qrCode: QrCodeRow; oneTimeActivationSecret: string | null }> = [];

      for (let i = 0; i < params.quantity; i++) {
        const publicCode = await generateUniquePublicCode(tx);
        const secret = initialStatus === 'unconfigured' ? generateActivationSecret() : null;

        const insertedQr = await tx
          .insert(qrCodes)
          .values({
            publicCode,
            category: params.category,
            platform: params.category === 'social_media' ? (params.platform ?? 'instagram') : null,
            ownerUid: params.ownerUid,
            businessId: resolvedBusinessId,
            hubMode,
            createdByUid: params.actor.uid,
            batchId: batch.id,
            templateId: resolvedTemplateId,
            status: initialStatus,
            destinationUrl: validatedUrl,
            destinationLabel: params.destinationLabel ?? null,
            businessName: params.businessName ?? null,
            configuredByUid: validatedUrl || resolvedBusinessId ? params.actor.uid : null,
            configuredAt: validatedUrl || resolvedBusinessId ? new Date() : null,
          })
          .returning();

        const qrRow = insertedQr[0];
        if (secret) {
          await tx.insert(activationCredentials).values({
            qrCodeId: qrRow.id,
            secretHash: hashActivationSecret(secret),
            hint: formatSecretHint(secret),
            expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
          });
        }

        items.push({ qrCode: qrRow, oneTimeActivationSecret: secret });
      }

      return { batch, items };
    });

    await recordAuditLog({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      action: 'qr_batch.create',
      targetType: 'qr_batch',
      targetId: result.batch.batchCode,
      metadata: {
        category: params.category,
        quantityCreated: result.items.length,
        orderReference: params.orderReference ?? null,
        templateId: resolvedTemplateId,
        preconfigured: Boolean(validatedUrl),
      },
    });

    return result;
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Database error in executeBatchGeneration:', error);
    throw new DomainError('Failed to generate QR batch.', 500);
  }
}

export async function createBatchQrCodes(params: {
  actor: UserProfile;
  name: string;
  category: QrCategory;
  platform?: SocialPlatform | null;
  quantity: number;
  orderReference?: string | null;
  ownerUid?: string | null;
  businessId?: number | null;
  hubMode?: boolean;
  templateId?: number | null;
}): Promise<{
  batch: QrBatchRow;
  items: Array<{ qrCode: QrCodeRow; oneTimeActivationSecret: string }>;
}> {
  if (params.actor.role !== 'admin') {
    throw new DomainError('Only Super Admin can generate QR batches.', 403);
  }
  const result = await executeBatchGeneration({
    ...params,
    ownerUid: params.ownerUid ?? null,
  });
  return {
    batch: result.batch,
    items: result.items.map((item) => ({
      qrCode: item.qrCode,
      oneTimeActivationSecret: item.oneTimeActivationSecret ?? '',
    })),
  };
}

export async function generateDynamicQrBatch(params: {
  actor: UserProfile;
  name: string;
  category: QrCategory;
  platform?: SocialPlatform | null;
  quantity: number;
  templateId?: number | null;
  businessId?: number | null;
  hubMode?: boolean;
  businessName?: string | null;
  destinationLabel?: string | null;
  destinationUrl?: string | null;
}): Promise<{
  batch: QrBatchRow;
  items: Array<{ qrCode: QrCodeRow; oneTimeActivationSecret: string | null }>;
}> {
  // Customers can only generate batches owned by themselves
  const ownerUid = params.actor.uid;
  return executeBatchGeneration({
    actor: params.actor,
    name: params.name,
    category: params.category,
    platform: params.platform ?? null,
    quantity: params.quantity,
    templateId: params.templateId ?? null,
    businessId: params.businessId ?? null,
    hubMode: params.hubMode,
    businessName: params.businessName ?? null,
    destinationLabel: params.destinationLabel ?? null,
    destinationUrl: params.destinationUrl ?? null,
    ownerUid,
  });
}

export async function listQrCodes(params: {
  requester: UserProfile;
  category?: QrCategory;
  status?: QrStatus | 'inactive';
  batchId?: number;
  search?: string;
}) {
  try {
    const conditions = [];

    if (params.requester.role !== 'admin') {
      conditions.push(eq(qrCodes.ownerUid, params.requester.uid));
    }
    if (params.category) {
      conditions.push(eq(qrCodes.category, params.category));
    }
    if (params.status === 'inactive') {
      conditions.push(inArray(qrCodes.status, ['unconfigured', 'disabled']));
    } else if (params.status) {
      conditions.push(eq(qrCodes.status, params.status));
    }
    if (params.batchId) {
      conditions.push(eq(qrCodes.batchId, params.batchId));
    }
    if (params.search && params.search.trim().length > 0) {
      const q = `%${params.search.trim()}%`;
      conditions.push(
        or(
          ilike(qrCodes.publicCode, q),
          ilike(qrCodes.businessName, q),
          ilike(qrCodes.destinationLabel, q),
          ilike(qrCodes.destinationUrl, q)
        )
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    return await db
      .select()
      .from(qrCodes)
      .where(whereClause)
      .orderBy(desc(qrCodes.createdAt))
      .limit(200);
  } catch (error) {
    console.error('Database query failed in listQrCodes:', error);
    throw new DomainError('Failed to load QR codes.', 500);
  }
}

export async function getQrByIdForUser(idOrCode: string | number, requester: UserProfile) {
  try {
    const rows =
      typeof idOrCode === 'number'
        ? await db.select().from(qrCodes).where(eq(qrCodes.id, idOrCode)).limit(1)
        : await db
            .select()
            .from(qrCodes)
            .where(eq(qrCodes.publicCode, idOrCode.trim().toUpperCase()))
            .limit(1);

    const qr = rows[0];
    if (!qr) {
      throw new DomainError('QR code not found.', 404);
    }

    if (requester.role !== 'admin' && qr.ownerUid !== requester.uid) {
      throw new DomainError('You do not have permission to view this QR code.', 403);
    }

    const template = qr.templateId ? await getTemplateById(qr.templateId) : null;
    const changeLogs = await db
      .select()
      .from(destinationChangeLogs)
      .where(eq(destinationChangeLogs.qrCodeId, qr.id))
      .orderBy(desc(destinationChangeLogs.createdAt))
      .limit(25);

    const creds = await db
      .select({
        id: activationCredentials.id,
        hint: activationCredentials.hint,
        expiresAt: activationCredentials.expiresAt,
        usedAt: activationCredentials.usedAt,
        revokedAt: activationCredentials.revokedAt,
        failedAttempts: activationCredentials.failedAttempts,
        createdAt: activationCredentials.createdAt,
      })
      .from(activationCredentials)
      .where(eq(activationCredentials.qrCodeId, qr.id))
      .orderBy(desc(activationCredentials.createdAt))
      .limit(5);

    return {
      qrCode: qr,
      template,
      changeLogs,
      activationCredentials: creds,
    };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Database query failed in getQrByIdForUser:', error);
    throw new DomainError('Failed to fetch QR details.', 500);
  }
}

export async function getPublicQrByCode(publicCode: string): Promise<PublicQrResolution> {
  try {
    const normalized = publicCode.trim().toUpperCase();
    const rows = await db
      .select()
      .from(qrCodes)
      .where(eq(qrCodes.publicCode, normalized))
      .limit(1);

    const qr = rows[0];
    if (!qr) {
      return { found: false, publicCode: normalized };
    }

    return {
      found: true,
      publicCode: qr.publicCode,
      category: qr.category as QrCategory,
      platform: (qr.platform as SocialPlatform | null) ?? null,
      status: qr.status as QrStatus,
      destinationUrl: qr.status === 'active' ? qr.destinationUrl : null,
      businessName: qr.businessName,
      destinationLabel: qr.destinationLabel,
      hubMode: Boolean(qr.hubMode || qr.businessId !== null),
      businessId: qr.businessId,
    };
  } catch (error) {
    console.error('Database query failed in getPublicQrByCode:', error);
    throw new DomainError('Unable to resolve QR code.', 500);
  }
}

export async function activateQrCode(params: {
  publicCode: string;
  destinationUrl?: string;
  platform?: SocialPlatform | null;
  businessName?: string | null;
  destinationLabel?: string | null;
  activationCode?: string;
  businessCategory?: BusinessCategorySlug;
  branchName?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  hubLinks?: Array<{
    linkType: HubLinkType;
    label: string;
    description?: string | null;
    destinationUrl: string;
    displayOrder: number;
    isEnabled: boolean;
  }>;
  requester?: UserProfile;
}): Promise<QrCodeRow> {
  const normalizedCode = params.publicCode.trim().toUpperCase();

  const existingRows = await db
    .select()
    .from(qrCodes)
    .where(eq(qrCodes.publicCode, normalizedCode))
    .limit(1);

  const existing = existingRows[0];
  if (!existing) {
    throw new DomainError('QR code not found.', 404);
  }

  if ((existing.status !== 'unconfigured' && existing.status !== 'unclaimed') || existing.destinationUrl !== null) {
    throw new DomainError(
      'This QR code has already been configured. Contact the administrator for destination changes.',
      409
    );
  }

  const category = existing.category as QrCategory;
  const resolvedPlatform =
    category === 'social_media'
      ? (params.platform ?? (existing.platform as SocialPlatform | null) ?? null)
      : null;

  const hasHubLinks = Boolean(params.hubLinks && params.hubLinks.length > 0);
  const normalizedHubLinks = (params.hubLinks ?? []).map((link, idx) => {
    const check = validateHubLinkUrl(link.linkType, link.destinationUrl);
    if (!check.valid || !check.normalizedUrl) {
      throw new DomainError(`Link "${link.label}": ${check.error ?? 'Invalid URL.'}`, 400);
    }
    return {
      linkType: link.linkType,
      label: link.label.trim(),
      description: link.description?.trim() || null,
      destinationUrl: check.normalizedUrl,
      displayOrder: link.displayOrder ?? idx,
      isEnabled: link.isEnabled,
    };
  });

  if (hasHubLinks && !normalizedHubLinks.some((l) => l.isEnabled)) {
    throw new DomainError('Enable at least one Smart Hub link to activate.', 400);
  }

  const logoCheck = validateBusinessLogoInput(params.logoUrl);
  if (!logoCheck.valid) {
    throw new DomainError(logoCheck.error ?? 'Invalid logo image or URL.', 400);
  }
  const normalizedLogoUrl = logoCheck.normalizedUrl;

  let primaryDestinationUrl: string | null = null;
  if (params.destinationUrl && params.destinationUrl.trim().length > 0) {
    const urlCheck = validateDestinationUrl(params.destinationUrl, category, resolvedPlatform);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      throw new DomainError(urlCheck.error ?? 'Invalid destination URL.', 400);
    }
    primaryDestinationUrl = urlCheck.normalizedUrl;
  } else if (hasHubLinks) {
    const googleLink = normalizedHubLinks.find((l) => l.linkType === 'google_review' && l.isEnabled);
    const firstEnabled = normalizedHubLinks.find((l) => l.isEnabled);
    primaryDestinationUrl = googleLink?.destinationUrl ?? firstEnabled?.destinationUrl ?? null;
  } else {
    throw new DomainError('A valid HTTPS destination URL or Smart Hub link is required.', 400);
  }

  const isAdmin = params.requester?.role === 'admin';
  const isAssignedOwner =
    Boolean(params.requester?.uid) &&
    existing.ownerUid !== null &&
    existing.ownerUid === params.requester?.uid;

  let matchedCredentialId: number | null = null;

  if (!isAdmin && !isAssignedOwner) {
    if (!params.activationCode || params.activationCode.trim().length === 0) {
      throw new DomainError(
        'An activation code is required to claim and configure this QR code.',
        403
      );
    }

    const candidates = await db
      .select()
      .from(activationCredentials)
      .where(
        and(
          eq(activationCredentials.qrCodeId, existing.id),
          isNull(activationCredentials.usedAt),
          isNull(activationCredentials.revokedAt)
        )
      )
      .orderBy(desc(activationCredentials.createdAt));

    const now = new Date();
    const validCandidates = candidates.filter(
      (c) => (!c.expiresAt || c.expiresAt > now) && c.failedAttempts < 10
    );

    if (validCandidates.length === 0) {
      throw new DomainError(
        'No active activation credential is available for this QR code. Contact the administrator.',
        403
      );
    }

    for (const cred of validCandidates) {
      if (verifyActivationSecret(params.activationCode, cred.secretHash)) {
        matchedCredentialId = cred.id;
        break;
      }
    }

    if (matchedCredentialId === null) {
      await db
        .update(activationCredentials)
        .set({ failedAttempts: validCandidates[0].failedAttempts + 1 })
        .where(eq(activationCredentials.id, validCandidates[0].id));
      throw new DomainError('Invalid activation code. Please check your insert card.', 403);
    }
  }

  const enableSmartHub = Boolean(hasHubLinks || existing.hubMode || params.businessCategory);

  const updatedRow = await db.transaction(async (tx) => {
    let businessId: number | null = existing.businessId;
    const ownerUid = existing.ownerUid ?? params.requester?.uid ?? null;

    if (enableSmartHub) {
      const bizName = params.businessName?.trim() || existing.businessName || 'My Business';
      if (businessId) {
        await tx
          .update(businesses)
          .set({
            name: bizName,
            categorySlug: params.businessCategory ?? 'other',
            branchName: params.branchName ?? null,
            description: params.description ?? null,
            logoUrl: normalizedLogoUrl,
            updatedAt: new Date(),
          })
          .where(eq(businesses.id, businessId));
      } else {
        const [newBiz] = await tx
          .insert(businesses)
          .values({
            ownerUid: ownerUid ?? `claimed:${existing.publicCode}`,
            name: bizName,
            categorySlug: params.businessCategory ?? 'other',
            branchName: params.branchName ?? null,
            description: params.description ?? null,
            logoUrl: normalizedLogoUrl,
          })
          .returning();
        businessId = newBiz.id;
      }

      if (hasHubLinks && businessId) {
        await tx.delete(businessLinks).where(eq(businessLinks.businessId, businessId));
        await tx.insert(businessLinks).values(
          normalizedHubLinks.map((link) => ({
            businessId: businessId!,
            linkType: link.linkType,
            label: link.label,
            description: link.description,
            destinationUrl: link.destinationUrl,
            displayOrder: link.displayOrder,
            isEnabled: link.isEnabled,
          }))
        );
      }
    }

    const updated = await tx
      .update(qrCodes)
      .set({
        status: 'active',
        destinationUrl: primaryDestinationUrl,
        platform: resolvedPlatform,
        businessId,
        hubMode: enableSmartHub,
        businessName: params.businessName ?? existing.businessName,
        destinationLabel: params.destinationLabel ?? existing.destinationLabel,
        configuredByUid: params.requester?.uid ?? 'activation-secret-claim',
        configuredAt: new Date(),
        ownerUid,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(qrCodes.id, existing.id),
          inArray(qrCodes.status, ['unconfigured', 'unclaimed']),
          isNull(qrCodes.destinationUrl)
        )
      )
      .returning();

    if (updated.length === 0) {
      throw new DomainError('This QR code has already been configured.', 409);
    }

    if (matchedCredentialId !== null) {
      const credUpdated = await tx
        .update(activationCredentials)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(activationCredentials.id, matchedCredentialId),
            isNull(activationCredentials.usedAt),
            isNull(activationCredentials.revokedAt)
          )
        )
        .returning();

      if (credUpdated.length === 0) {
        throw new DomainError('This activation code has already been used.', 409);
      }
    } else {
      await tx
        .update(activationCredentials)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(activationCredentials.qrCodeId, existing.id),
            isNull(activationCredentials.usedAt),
            isNull(activationCredentials.revokedAt)
          )
        );
    }

    return updated[0];
  });

  await recordAuditLog({
    actorUid: params.requester?.uid ?? 'activation-secret-claim',
    actorEmail: params.requester?.email ?? null,
    action: 'qr.activate',
    targetType: 'qr_code',
    targetId: updatedRow.publicCode,
    metadata: {
      category: updatedRow.category,
      hubMode: updatedRow.hubMode,
      claimedViaSecret: matchedCredentialId !== null,
    },
  });

  return updatedRow;
}

export async function adminUpdateDestination(params: {
  id: number;
  admin: UserProfile;
  destinationUrl: string;
  platform?: SocialPlatform | null;
  businessName?: string | null;
  destinationLabel?: string | null;
  reason: string;
}): Promise<QrCodeRow> {
  if (params.admin.role !== 'admin') {
    throw new DomainError('Only the Super Admin can modify saved destinations.', 403);
  }

  const rows = await db.select().from(qrCodes).where(eq(qrCodes.id, params.id)).limit(1);
  const existing = rows[0];
  if (!existing) {
    throw new DomainError('QR code not found.', 404);
  }

  const category = existing.category as QrCategory;
  const resolvedPlatform =
    category === 'social_media'
      ? (params.platform ?? (existing.platform as SocialPlatform | null) ?? null)
      : null;

  const check = validateDestinationUrl(params.destinationUrl, category, resolvedPlatform);
  if (!check.valid || !check.normalizedUrl) {
    throw new DomainError(check.error ?? 'Invalid destination URL.', 400);
  }

  const normalizedUrl = check.normalizedUrl;

  const updated = await db.transaction(async (tx) => {
    const nextStatus = existing.status === 'unconfigured' ? 'active' : existing.status;
    const saved = await tx
      .update(qrCodes)
      .set({
        destinationUrl: normalizedUrl,
        platform: resolvedPlatform,
        businessName:
          params.businessName !== undefined ? params.businessName : existing.businessName,
        destinationLabel:
          params.destinationLabel !== undefined
            ? params.destinationLabel
            : existing.destinationLabel,
        status: nextStatus,
        configuredByUid: existing.configuredByUid ?? params.admin.uid,
        configuredAt: existing.configuredAt ?? new Date(),
        updatedAt: new Date(),
      })
      .where(eq(qrCodes.id, existing.id))
      .returning();

    await tx.insert(destinationChangeLogs).values({
      qrCodeId: existing.id,
      changedByUid: params.admin.uid,
      oldDestinationUrl: existing.destinationUrl,
      newDestinationUrl: normalizedUrl,
      reason: params.reason,
    });

    return saved[0];
  });

  await recordAuditLog({
    actorUid: params.admin.uid,
    actorEmail: params.admin.email,
    action: 'qr.destination_update',
    targetType: 'qr_code',
    targetId: existing.publicCode,
    metadata: {
      oldDestinationUrl: existing.destinationUrl,
      newDestinationUrl: normalizedUrl,
      reason: params.reason,
    },
  });

  return updated;
}

export async function adminUpdateStatus(params: {
  id: number;
  admin: UserProfile;
  status: 'active' | 'disabled' | 'archived' | 'revoked' | 'expired';
  reason?: string;
}): Promise<QrCodeRow> {
  if (params.admin.role !== 'admin') {
    throw new DomainError('Only the Super Admin can change QR code status.', 403);
  }

  const rows = await db.select().from(qrCodes).where(eq(qrCodes.id, params.id)).limit(1);
  const existing = rows[0];
  if (!existing) {
    throw new DomainError('QR code not found.', 404);
  }

  if (
    params.status === 'active' &&
    !existing.destinationUrl &&
    !existing.hubMode &&
    !existing.businessId
  ) {
    throw new DomainError('Cannot set an unconfigured QR code to active without a destination.', 400);
  }

  const updated = await db
    .update(qrCodes)
    .set({ status: params.status, updatedAt: new Date() })
    .where(eq(qrCodes.id, existing.id))
    .returning();

  await recordAuditLog({
    actorUid: params.admin.uid,
    actorEmail: params.admin.email,
    action: 'qr.status_change',
    targetType: 'qr_code',
    targetId: existing.publicCode,
    metadata: {
      previousStatus: existing.status,
      newStatus: params.status,
      reason: params.reason ?? null,
    },
  });

  return updated[0];
}

export async function adminAssignOwner(params: {
  id: number;
  admin: UserProfile;
  ownerUid: string | null;
}): Promise<QrCodeRow> {
  if (params.admin.role !== 'admin') {
    throw new DomainError('Only the Super Admin can assign QR ownership.', 403);
  }

  const rows = await db.select().from(qrCodes).where(eq(qrCodes.id, params.id)).limit(1);
  const existing = rows[0];
  if (!existing) {
    throw new DomainError('QR code not found.', 404);
  }

  const updated = await db
    .update(qrCodes)
    .set({ ownerUid: params.ownerUid, updatedAt: new Date() })
    .where(eq(qrCodes.id, existing.id))
    .returning();

  await recordAuditLog({
    actorUid: params.admin.uid,
    actorEmail: params.admin.email,
    action: 'qr.assign_owner',
    targetType: 'qr_code',
    targetId: existing.publicCode,
    metadata: { previousOwnerUid: existing.ownerUid, newOwnerUid: params.ownerUid },
  });

  return updated[0];
}

export async function adminReissueActivationCredential(params: {
  id: number;
  admin: UserProfile;
}): Promise<{ oneTimeActivationSecret: string; hint: string }> {
  if (params.admin.role !== 'admin') {
    throw new DomainError('Only the Super Admin can reissue activation credentials.', 403);
  }

  const rows = await db.select().from(qrCodes).where(eq(qrCodes.id, params.id)).limit(1);
  const existing = rows[0];
  if (!existing) {
    throw new DomainError('QR code not found.', 404);
  }
  if (existing.status !== 'unconfigured') {
    throw new DomainError('Activation credentials apply only to unconfigured QR codes.', 400);
  }

  const secret = generateActivationSecret();
  const hint = formatSecretHint(secret);

  await db.transaction(async (tx) => {
    await tx
      .update(activationCredentials)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(activationCredentials.qrCodeId, existing.id),
          isNull(activationCredentials.usedAt),
          isNull(activationCredentials.revokedAt)
        )
      );

    await tx.insert(activationCredentials).values({
      qrCodeId: existing.id,
      secretHash: hashActivationSecret(secret),
      hint,
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });
  });

  await recordAuditLog({
    actorUid: params.admin.uid,
    actorEmail: params.admin.email,
    action: 'activation_credential.reissue',
    targetType: 'qr_code',
    targetId: existing.publicCode,
    metadata: { hint },
  });

  return { oneTimeActivationSecret: secret, hint };
}

export async function adminRevokeActivationCredentials(params: {
  id: number;
  admin: UserProfile;
}): Promise<void> {
  if (params.admin.role !== 'admin') {
    throw new DomainError('Only the Super Admin can revoke activation credentials.', 403);
  }

  const rows = await db.select().from(qrCodes).where(eq(qrCodes.id, params.id)).limit(1);
  const existing = rows[0];
  if (!existing) {
    throw new DomainError('QR code not found.', 404);
  }

  await db
    .update(activationCredentials)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(activationCredentials.qrCodeId, existing.id),
        isNull(activationCredentials.usedAt),
        isNull(activationCredentials.revokedAt)
      )
    );

  await recordAuditLog({
    actorUid: params.admin.uid,
    actorEmail: params.admin.email,
    action: 'activation_credential.revoke',
    targetType: 'qr_code',
    targetId: existing.publicCode,
    metadata: {},
  });
}

export async function updateQrTemplateSelection(params: {
  id: number;
  requester: UserProfile;
  templateId: number;
}): Promise<QrCodeRow> {
  const rows = await db.select().from(qrCodes).where(eq(qrCodes.id, params.id)).limit(1);
  const existing = rows[0];
  if (!existing) {
    throw new DomainError('QR code not found.', 404);
  }
  if (params.requester.role !== 'admin' && existing.ownerUid !== params.requester.uid) {
    throw new DomainError('Permission denied.', 403);
  }

  const tpl = await getTemplateById(params.templateId);
  if (
    !tpl ||
    (params.requester.role !== 'admin' && !tpl.isPublished) ||
    !tpl.compatibleCategories.includes(existing.category)
  ) {
    throw new DomainError('Incompatible or unpublished print template.', 400);
  }

  const updated = await db
    .update(qrCodes)
    .set({ templateId: tpl.id, updatedAt: new Date() })
    .where(eq(qrCodes.id, existing.id))
    .returning();

  return updated[0];
}

export function detectDeviceType(userAgent?: string | null): 'mobile' | 'tablet' | 'desktop' | 'other' {
  if (!userAgent) return 'other';
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return 'tablet';
  if (/mobi|android|iphone/.test(ua)) return 'mobile';
  if (/mozilla|chrome|safari|firefox|edge/.test(ua)) return 'desktop';
  return 'other';
}

export async function recordScanEvent(
  qrCodeId: number,
  category: string,
  userAgent?: string | null
): Promise<void> {
  try {
    await db
      .update(qrCodes)
      .set({ scanCount: sql`${qrCodes.scanCount} + 1` })
      .where(eq(qrCodes.id, qrCodeId));

    await db.insert(qrScanEvents).values({
      qrCodeId,
      category,
      deviceType: detectDeviceType(userAgent),
    });
  } catch (error) {
    console.error('Non-blocking scan event recording failed:', error);
  }
}

export async function listBatchesForAdmin() {
  try {
    return await db.select().from(qrBatches).orderBy(desc(qrBatches.createdAt)).limit(100);
  } catch (error) {
    console.error('Database query failed in listBatchesForAdmin:', error);
    throw new DomainError('Failed to load batches.', 500);
  }
}

export async function listBatchesForUser(requester: UserProfile) {
  try {
    if (requester.role === 'admin') {
      return await listBatchesForAdmin();
    }
    return await db
      .select()
      .from(qrBatches)
      .where(eq(qrBatches.createdByUid, requester.uid))
      .orderBy(desc(qrBatches.createdAt))
      .limit(100);
  } catch (error) {
    console.error('Database query failed in listBatchesForUser:', error);
    throw new DomainError('Failed to load generated batches.', 500);
  }
}

export async function getBatchDetailForUser(batchId: number, requester: UserProfile) {
  try {
    const batchRows = await db
      .select()
      .from(qrBatches)
      .where(eq(qrBatches.id, batchId))
      .limit(1);
    const batch = batchRows[0];
    if (!batch) {
      throw new DomainError('Batch not found.', 404);
    }

    const items = await db
      .select()
      .from(qrCodes)
      .where(eq(qrCodes.batchId, batch.id))
      .orderBy(qrCodes.id);

    if (requester.role !== 'admin') {
      const ownsBatch =
        batch.createdByUid === requester.uid ||
        (items.length > 0 && items.every((item) => item.ownerUid === requester.uid));
      if (!ownsBatch) {
        throw new DomainError('You do not have permission to access this batch.', 403);
      }
    }

    return { batch, items };
  } catch (error) {
    if (error instanceof DomainError) throw error;
    console.error('Database query failed in getBatchDetailForUser:', error);
    throw new DomainError('Failed to load batch details.', 500);
  }
}

export async function updateBatchTemplateForUser(params: {
  batchId: number;
  requester: UserProfile;
  templateId: number;
}) {
  const { batch, items } = await getBatchDetailForUser(params.batchId, params.requester);
  const tpl = await getTemplateById(params.templateId);
  if (
    !tpl ||
    (params.requester.role !== 'admin' && !tpl.isPublished) ||
    !tpl.compatibleCategories.includes(batch.category)
  ) {
    throw new DomainError('Incompatible or unpublished print template.', 400);
  }

  if (items.length > 0) {
    await db
      .update(qrCodes)
      .set({ templateId: tpl.id, updatedAt: new Date() })
      .where(eq(qrCodes.batchId, batch.id));
  }

  await recordAuditLog({
    actorUid: params.requester.uid,
    actorEmail: params.requester.email,
    action: 'qr_batch.template_update',
    targetType: 'qr_batch',
    targetId: batch.batchCode,
    metadata: { templateId: tpl.id, templateName: tpl.name },
  });

  return { batch, template: tpl, updatedCount: items.length };
}

export async function verifyQrCodesOwnership(publicCodes: string[], requester: UserProfile) {
  if (requester.role === 'admin') return;
  const normalized = Array.from(new Set(publicCodes.map((c) => c.trim().toUpperCase())));
  const rows = await db
    .select({ publicCode: qrCodes.publicCode, ownerUid: qrCodes.ownerUid })
    .from(qrCodes)
    .where(inArray(qrCodes.publicCode, normalized));

  const byCode = new Map(rows.map((r) => [r.publicCode, r.ownerUid]));
  for (const code of normalized) {
    const owner = byCode.get(code);
    if (!owner || owner !== requester.uid) {
      throw new DomainError('You can only export insert sheets for QR codes you own.', 403);
    }
  }
}

export async function getAdminOverviewStats() {
  try {
    const allCodes = await db.select().from(qrCodes);
    const totalUsersRows = await db.select({ value: count() }).from(users);
    const totalUsers = totalUsersRows[0]?.value ?? 0;

    let activeCount = 0;
    let unconfiguredCount = 0;
    let disabledCount = 0;
    let totalScans = 0;

    for (const c of allCodes) {
      totalScans += c.scanCount;
      if (c.status === 'active') activeCount += 1;
      else if (c.status === 'unconfigured') unconfiguredCount += 1;
      else if (c.status === 'disabled') disabledCount += 1;
    }

    return {
      totalCodes: allCodes.length,
      activeCount,
      unconfiguredCount,
      disabledCount,
      totalScans,
      totalUsers,
      recentCodes: allCodes
        .slice()
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, 8),
    };
  } catch (error) {
    console.error('Database query failed in getAdminOverviewStats:', error);
    throw new DomainError('Failed to load admin overview.', 500);
  }
}

export async function getCustomerOverviewStats(uid: string) {
  try {
    const ownedCodes = await db
      .select()
      .from(qrCodes)
      .where(eq(qrCodes.ownerUid, uid))
      .orderBy(desc(qrCodes.createdAt));

    let activeCount = 0;
    let unconfiguredCount = 0;
    let disabledCount = 0;
    let totalScans = 0;

    for (const c of ownedCodes) {
      totalScans += c.scanCount;
      if (c.status === 'active') activeCount += 1;
      else if (c.status === 'unconfigured') unconfiguredCount += 1;
      else if (c.status === 'disabled') disabledCount += 1;
    }

    return {
      totalCodes: ownedCodes.length,
      activeCount,
      unconfiguredCount,
      disabledCount,
      totalScans,
      recentCodes: ownedCodes.slice(0, 6),
    };
  } catch (error) {
    console.error('Database query failed in getCustomerOverviewStats:', error);
    throw new DomainError('Failed to load customer overview.', 500);
  }
}
