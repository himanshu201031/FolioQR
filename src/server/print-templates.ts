import type { NextRequest } from 'next/server';
import type { QrCategory } from '../lib/validation/qr.ts';
import { HttpError } from './errors.ts';
import { parsePositiveInt } from './http.ts';
import { listBatchesForAdmin, listQrCodes } from './services/qr-codes.ts';
import {
  getDefaultTemplateForCategory,
  getTemplateById,
  type QrTemplateRecord,
} from './services/templates.ts';
import type { UserProfile } from './services/users.ts';

function templateIdParam(request: NextRequest): number | null {
  return parsePositiveInt(request.nextUrl.searchParams.get('templateId'));
}

export async function findQrTemplate(
  request: NextRequest,
  detail: { template: QrTemplateRecord | null; qrCode: { category: string } }
): Promise<QrTemplateRecord | null> {
  const templateId = templateIdParam(request);
  return templateId
    ? getTemplateById(templateId)
    : detail.template ?? (await getDefaultTemplateForCategory(detail.qrCode.category as QrCategory));
}

export async function findBatchTemplate(
  request: NextRequest,
  batch: { category: string },
  items: { templateId: number | null }[]
): Promise<QrTemplateRecord | null> {
  const templateId = templateIdParam(request) ?? items[0].templateId;
  return templateId
    ? getTemplateById(templateId)
    : getDefaultTemplateForCategory(batch.category as QrCategory);
}

export function isExportableTemplate(
  template: QrTemplateRecord | null,
  profile: UserProfile,
  category: string
): template is QrTemplateRecord {
  return Boolean(
    template &&
      (profile.role === 'admin' || template.isPublished) &&
      template.compatibleCategories.includes(category)
  );
}

export async function loadAdminBatch(id: number, profile: UserProfile) {
  const batches = await listBatchesForAdmin();
  const batch = batches.find((b) => b.id === id);
  if (!batch) throw new HttpError('Batch not found.', 404);
  const items = await listQrCodes({ requester: profile, batchId: id });
  return { batch, items };
}

export async function findAdminBatchTemplate(
  batch: { category: string },
  items: { templateId: number | null }[]
): Promise<QrTemplateRecord | null> {
  return (
    (items[0]?.templateId ? await getTemplateById(items[0].templateId) : null) ??
    (await getDefaultTemplateForCategory(batch.category as QrCategory))
  );
}
