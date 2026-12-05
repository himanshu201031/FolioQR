import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { qrCodes } from '../db/schema.ts';
import { getPublicQrByCode, recordScanEvent } from './services/qr-codes.ts';

const UNAVAILABLE_STATUSES = new Set(['disabled', 'archived', 'revoked', 'expired']);

type PublicQrResolution = Awaited<ReturnType<typeof getPublicQrByCode>>;

export type PublicQrDecision =
  | { kind: 'redirect'; publicCode: string; destinationUrl: string }
  | { kind: 'page'; publicCode: string; statusCode: 200 | 404 | 410; active: boolean };

function pageStatusCode(resolution: PublicQrResolution): 200 | 404 | 410 {
  if (!resolution.found) return 404;
  return resolution.status && UNAVAILABLE_STATUSES.has(resolution.status) ? 410 : 200;
}

// Permanent Public QR Resolver: /q/:code (Smart Hub page or 307 Direct Redirect)
export async function resolvePublicQr(code: string): Promise<PublicQrDecision> {
  const resolution = await getPublicQrByCode(code);
  const active = resolution.found && resolution.status === 'active';
  if (active && !resolution.hubMode && resolution.destinationUrl) {
    return { kind: 'redirect', publicCode: resolution.publicCode, destinationUrl: resolution.destinationUrl };
  }
  return {
    kind: 'page',
    publicCode: resolution.publicCode,
    statusCode: active ? 200 : pageStatusCode(resolution),
    active,
  };
}

// Public Smart Hub & Review Flow pages only need the HTTP status of the code lookup
export async function resolvePublicPageStatus(code: string): Promise<200 | 404 | 410> {
  return pageStatusCode(await getPublicQrByCode(code));
}

export async function recordScanForPublicCode(publicCode: string, userAgent?: string): Promise<void> {
  const rows = await db
    .select({ id: qrCodes.id, category: qrCodes.category })
    .from(qrCodes)
    .where(eq(qrCodes.publicCode, publicCode))
    .limit(1);
  if (rows[0]) {
    await recordScanEvent(rows[0].id, rows[0].category, userAgent);
  }
}
