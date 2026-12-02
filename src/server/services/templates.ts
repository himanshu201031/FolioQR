import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { qrTemplates, type TemplateThemeConfig } from '../../db/schema.ts';
import type { QrCategory } from '../../lib/validation/qr.ts';
import { recordAuditLog } from './audit.ts';

export type QrTemplateRecord = typeof qrTemplates.$inferSelect;

const DEFAULT_TEMPLATES: Array<{
  slug: string;
  name: string;
  description: string;
  compatibleCategories: QrCategory[];
  widthMm: number;
  heightMm: number;
  qrXMm: number;
  qrYMm: number;
  qrSizeMm: number;
  titleText: string;
  subtitleText: string;
  ctaText: string;
  isPublished: boolean;
  hasBleedMarks: boolean;
  themeConfig: TemplateThemeConfig;
}> = [
  {
    slug: 'google-review-square-sticker',
    name: 'Google Review Square Sticker (80 × 80 mm)',
    description: 'Compact counter or window sticker with high-contrast quiet zone.',
    compatibleCategories: ['google_review'],
    widthMm: 80,
    heightMm: 80,
    qrXMm: 18,
    qrYMm: 22,
    qrSizeMm: 44,
    titleText: 'Review us on Google',
    subtitleText: 'Share your experience with our team',
    ctaText: 'Scan to leave a review',
    isPublished: true,
    hasBleedMarks: false,
    themeConfig: {
      backgroundHex: '#FFFFFF',
      accentHex: '#1D4ED8',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#CBD5E1',
      layoutVariant: 'sticker',
    },
  },
  {
    slug: 'google-review-table-tent',
    name: 'Google Review Table-Top Tent (100 × 148 mm)',
    description: 'Freestanding checkout or dining table display card.',
    compatibleCategories: ['google_review'],
    widthMm: 100,
    heightMm: 148,
    qrXMm: 21,
    qrYMm: 44,
    qrSizeMm: 58,
    titleText: 'How did we do today?',
    subtitleText: 'Your feedback helps local guests discover us',
    ctaText: 'Scan to review on Google',
    isPublished: true,
    hasBleedMarks: true,
    themeConfig: {
      backgroundHex: '#F8FAFC',
      accentHex: '#1E40AF',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#CBD5E1',
      layoutVariant: 'tent',
    },
  },
  {
    slug: 'social-counter-display',
    name: 'Social Counter Display (90 × 120 mm)',
    description: 'Clean vertical card for reception desks and retail counters.',
    compatibleCategories: ['social_media'],
    widthMm: 90,
    heightMm: 120,
    qrXMm: 19,
    qrYMm: 34,
    qrSizeMm: 52,
    titleText: 'Follow us online',
    subtitleText: 'Latest updates, hours & announcements',
    ctaText: 'Scan to open profile',
    isPublished: true,
    hasBleedMarks: false,
    themeConfig: {
      backgroundHex: '#FFFFFF',
      accentHex: '#0F172A',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#E2E8F0',
      layoutVariant: 'counter',
    },
  },
  {
    slug: 'social-square-sticker',
    name: 'Social Profile Square Sticker (75 × 75 mm)',
    description: 'Packaging insert or storefront decal for one social channel.',
    compatibleCategories: ['social_media'],
    widthMm: 75,
    heightMm: 75,
    qrXMm: 16,
    qrYMm: 20,
    qrSizeMm: 43,
    titleText: 'Connect with us',
    subtitleText: 'Point your phone camera to open',
    ctaText: 'Scan to follow',
    isPublished: true,
    hasBleedMarks: false,
    themeConfig: {
      backgroundHex: '#F8FAFC',
      accentHex: '#1D4ED8',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#CBD5E1',
      layoutVariant: 'sticker',
    },
  },
  {
    slug: 'custom-a6-menu-poster',
    name: 'A6 Menu & Link Poster (105 × 148 mm)',
    description: 'Table or wall poster for digital menus, bookings, and catalogues.',
    compatibleCategories: ['custom_url'],
    widthMm: 105,
    heightMm: 148,
    qrXMm: 22,
    qrYMm: 44,
    qrSizeMm: 61,
    titleText: 'Scan to view',
    subtitleText: 'Instant access on your mobile device',
    ctaText: 'Open destination link',
    isPublished: true,
    hasBleedMarks: true,
    themeConfig: {
      backgroundHex: '#FFFFFF',
      accentHex: '#0F172A',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#CBD5E1',
      layoutVariant: 'poster',
    },
  },
  {
    slug: 'universal-business-card',
    name: 'Business Card Insert (85 × 55 mm)',
    description: 'Standard European business card format compatible with all QR types.',
    compatibleCategories: ['google_review', 'social_media', 'custom_url'],
    widthMm: 85,
    heightMm: 55,
    qrXMm: 47,
    qrYMm: 10,
    qrSizeMm: 34,
    titleText: 'Scan to connect',
    subtitleText: 'Permanent dynamic QR code',
    ctaText: 'Point camera here',
    isPublished: true,
    hasBleedMarks: true,
    themeConfig: {
      backgroundHex: '#FFFFFF',
      accentHex: '#1D4ED8',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#CBD5E1',
      layoutVariant: 'card',
    },
  },
  {
    slug: 'google-review-white-card',
    name: 'White Review Card — NFC & QR (90 × 90 mm)',
    description: 'White Google Review counter card with dynamic QR replacement inside corner brackets.',
    compatibleCategories: ['google_review', 'social_media', 'custom_url'],
    widthMm: 90,
    heightMm: 90,
    qrXMm: 59,
    qrYMm: 34,
    qrSizeMm: 23,
    titleText: 'Review us on Google',
    subtitleText: 'A small review makes a big difference!',
    ctaText: 'SCAN QR CODE',
    isPublished: true,
    hasBleedMarks: false,
    themeConfig: {
      backgroundHex: '#FFFFFF',
      accentHex: '#1D4ED8',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#CBD5E1',
      layoutVariant: 'card',
      cardImageVariant: 'white_review_card',
    },
  },
  {
    slug: 'google-review-black-card',
    name: 'Black & Gold Review Card — NFC & QR (90 × 90 mm)',
    description: 'Black and gold Google Review card with ornate border and dynamic QR replacement.',
    compatibleCategories: ['google_review', 'social_media', 'custom_url'],
    widthMm: 90,
    heightMm: 90,
    qrXMm: 60,
    qrYMm: 32,
    qrSizeMm: 24,
    titleText: 'Review us on Google',
    subtitleText: 'Your Feedback Helps Us Grow',
    ctaText: 'SCAN QR CODE',
    isPublished: true,
    hasBleedMarks: false,
    themeConfig: {
      backgroundHex: '#0B0B0B',
      accentHex: '#EAB308',
      textHex: '#FFFFFF',
      mutedTextHex: '#FACC15',
      borderHex: '#CA8A04',
      layoutVariant: 'card',
      cardImageVariant: 'black_review_card',
    },
  },
];

let seededOnce = false;

export async function ensureSeedTemplates(): Promise<void> {
  if (seededOnce) {
    return;
  }
  try {
    for (const tpl of DEFAULT_TEMPLATES) {
      await db
        .insert(qrTemplates)
        .values({
          slug: tpl.slug,
          name: tpl.name,
          description: tpl.description,
          compatibleCategories: tpl.compatibleCategories,
          widthMm: tpl.widthMm,
          heightMm: tpl.heightMm,
          qrXMm: tpl.qrXMm,
          qrYMm: tpl.qrYMm,
          qrSizeMm: tpl.qrSizeMm,
          titleText: tpl.titleText,
          subtitleText: tpl.subtitleText,
          ctaText: tpl.ctaText,
          themeConfig: tpl.themeConfig,
          isPublished: tpl.isPublished,
          hasBleedMarks: tpl.hasBleedMarks,
          version: 1,
        })
        .onConflictDoNothing({ target: qrTemplates.slug });
    }
    seededOnce = true;
  } catch (error) {
    console.error('Failed to seed default templates:', error);
  }
}

export async function listTemplates(options?: {
  publishedOnly?: boolean;
  category?: QrCategory;
}): Promise<QrTemplateRecord[]> {
  await ensureSeedTemplates();
  try {
    const rows = options?.publishedOnly
      ? await db
          .select()
          .from(qrTemplates)
          .where(eq(qrTemplates.isPublished, true))
          .orderBy(asc(qrTemplates.id))
      : await db.select().from(qrTemplates).orderBy(asc(qrTemplates.id));

    if (options?.category) {
      const cat = options.category;
      return rows.filter((row) => row.compatibleCategories.includes(cat));
    }
    return rows;
  } catch (error) {
    console.error('Database query failed in listTemplates:', error);
    throw new Error('Failed to load print templates.', { cause: error });
  }
}

export async function getTemplateById(id: number): Promise<QrTemplateRecord | null> {
  await ensureSeedTemplates();
  try {
    const rows = await db.select().from(qrTemplates).where(eq(qrTemplates.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getTemplateById:', error);
    throw new Error('Failed to load print template.', { cause: error });
  }
}

export async function getDefaultTemplateForCategory(
  category: QrCategory
): Promise<QrTemplateRecord | null> {
  const compatible = await listTemplates({ publishedOnly: true, category });
  return compatible[0] ?? null;
}

export async function createTemplate(
  input: {
    name: string;
    slug: string;
    description: string;
    compatibleCategories: QrCategory[];
    widthMm: number;
    heightMm: number;
    qrXMm: number;
    qrYMm: number;
    qrSizeMm: number;
    titleText: string;
    subtitleText: string;
    ctaText: string;
    isPublished: boolean;
    hasBleedMarks: boolean;
    themeConfig: TemplateThemeConfig;
  },
  adminUid: string,
  adminEmail: string
): Promise<QrTemplateRecord> {
  try {
    const created = await db
      .insert(qrTemplates)
      .values({
        ...input,
        createdByUid: adminUid,
        version: 1,
      })
      .returning();

    await recordAuditLog({
      actorUid: adminUid,
      actorEmail: adminEmail,
      action: 'template.create',
      targetType: 'qr_template',
      targetId: String(created[0].id),
      metadata: { slug: created[0].slug, name: created[0].name },
    });

    return created[0];
  } catch (error) {
    console.error('Database query failed in createTemplate:', error);
    throw new Error('Failed to create print template. Slug may already exist.', { cause: error });
  }
}

export async function updateTemplate(
  id: number,
  patch: Partial<{
    name: string;
    description: string;
    compatibleCategories: QrCategory[];
    widthMm: number;
    heightMm: number;
    qrXMm: number;
    qrYMm: number;
    qrSizeMm: number;
    titleText: string;
    subtitleText: string;
    ctaText: string;
    isPublished: boolean;
    hasBleedMarks: boolean;
    themeConfig: TemplateThemeConfig;
  }>,
  adminUid: string,
  adminEmail: string
): Promise<QrTemplateRecord | null> {
  try {
    const existing = await getTemplateById(id);
    if (!existing) {
      return null;
    }

    const updated = await db
      .update(qrTemplates)
      .set({
        ...patch,
        version: existing.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(qrTemplates.id, id))
      .returning();

    await recordAuditLog({
      actorUid: adminUid,
      actorEmail: adminEmail,
      action: 'template.update',
      targetType: 'qr_template',
      targetId: String(id),
      metadata: { version: updated[0].version, isPublished: updated[0].isPublished },
    });

    return updated[0] ?? null;
  } catch (error) {
    console.error('Database query failed in updateTemplate:', error);
    throw new Error('Failed to update print template.', { cause: error });
  }
}
