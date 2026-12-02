import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { qrCodes, qrScanEvents } from '../../db/schema.ts';
import { QR_CATEGORIES, type QrCategory } from '../../lib/validation/qr.ts';
import { DomainError } from './qr-codes.ts';

export interface DailyScanPoint {
  date: string;
  scans: number;
}

export interface CategoryBreakdownItem {
  category: QrCategory;
  codes: number;
  scans: number;
}

export interface DeviceBreakdownItem {
  deviceType: string;
  scans: number;
}

export interface TopQrItem {
  id: number;
  publicCode: string;
  category: QrCategory;
  businessName: string | null;
  destinationLabel: string | null;
  scanCount: number;
}

export interface AnalyticsSummary {
  days: number;
  totalCodes: number;
  totalScansAllTime: number;
  totalScansInWindow: number;
  dailySeries: DailyScanPoint[];
  byCategory: CategoryBreakdownItem[];
  byDevice: DeviceBreakdownItem[];
  topCodes: TopQrItem[];
}

function formatDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getAnalyticsSummary(params: {
  scope: 'admin' | 'customer';
  uid?: string;
  days?: number;
}): Promise<AnalyticsSummary> {
  const days = Math.min(90, Math.max(7, params.days ?? 14));

  try {
    const ownedOrAllCodes =
      params.scope === 'customer' && params.uid
        ? await db.select().from(qrCodes).where(eq(qrCodes.ownerUid, params.uid))
        : await db.select().from(qrCodes);

    const startDate = new Date();
    startDate.setUTCHours(0, 0, 0, 0);
    startDate.setUTCDate(startDate.getUTCDate() - (days - 1));

    const codeIds = ownedOrAllCodes.map((c) => c.id);
    let events: Array<typeof qrScanEvents.$inferSelect> = [];

    if (codeIds.length > 0) {
      events =
        params.scope === 'customer'
          ? await db
              .select()
              .from(qrScanEvents)
              .where(
                and(
                  inArray(qrScanEvents.qrCodeId, codeIds),
                  gte(qrScanEvents.scannedAt, startDate)
                )
              )
              .orderBy(desc(qrScanEvents.scannedAt))
          : await db
              .select()
              .from(qrScanEvents)
              .where(gte(qrScanEvents.scannedAt, startDate))
              .orderBy(desc(qrScanEvents.scannedAt));
    }

    const dailyMap = new Map<string, number>();
    for (let i = 0; i < days; i++) {
      const d = new Date(startDate);
      d.setUTCDate(startDate.getUTCDate() + i);
      dailyMap.set(formatDayKey(d), 0);
    }

    const deviceMap = new Map<string, number>([
      ['mobile', 0],
      ['desktop', 0],
      ['tablet', 0],
      ['other', 0],
    ]);

    for (const ev of events) {
      const dayKey = formatDayKey(ev.scannedAt);
      if (dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, (dailyMap.get(dayKey) ?? 0) + 1);
      }
      deviceMap.set(ev.deviceType, (deviceMap.get(ev.deviceType) ?? 0) + 1);
    }

    const categoryMap = new Map<QrCategory, { codes: number; scans: number }>();
    for (const cat of QR_CATEGORIES) {
      categoryMap.set(cat, { codes: 0, scans: 0 });
    }

    let totalScansAllTime = 0;
    for (const c of ownedOrAllCodes) {
      totalScansAllTime += c.scanCount;
      const cat = c.category as QrCategory;
      const entry = categoryMap.get(cat);
      if (entry) {
        entry.codes += 1;
        entry.scans += c.scanCount;
      }
    }

    const topCodes: TopQrItem[] = ownedOrAllCodes
      .slice()
      .sort((a, b) => b.scanCount - a.scanCount)
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        publicCode: c.publicCode,
        category: c.category as QrCategory,
        businessName: c.businessName,
        destinationLabel: c.destinationLabel,
        scanCount: c.scanCount,
      }));

    return {
      days,
      totalCodes: ownedOrAllCodes.length,
      totalScansAllTime,
      totalScansInWindow: events.length,
      dailySeries: Array.from(dailyMap.entries()).map(([date, scans]) => ({ date, scans })),
      byCategory: QR_CATEGORIES.map((category) => ({
        category,
        codes: categoryMap.get(category)?.codes ?? 0,
        scans: categoryMap.get(category)?.scans ?? 0,
      })),
      byDevice: Array.from(deviceMap.entries()).map(([deviceType, scans]) => ({
        deviceType,
        scans,
      })),
      topCodes,
    };
  } catch (error) {
    console.error('Database query failed in getAnalyticsSummary:', error);
    throw new DomainError('Failed to load scan analytics.', 500);
  }
}
