import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  businesses,
  businessLinkClicks,
  businessLinks,
  businessUsage,
  categoryCatalog,
  categoryTags,
  promptTemplates,
  qrCodes,
  qrScanEvents,
} from '../../db/schema.ts';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_CATEGORY_LABELS,
  CATEGORY_PROMPT_KEY_MAP,
  REVIEW_LANGUAGES,
  SMART_HUB_THEME_PRESETS,
  validateBusinessLogoInput,
  validateHubLinkUrl,
  type BusinessCategorySlug,
  type HubLinkType,
  type QrCategory,
  type QrStatus,
  type ReviewLanguage,
  type SmartHubThemePreset,
  type TagSentiment,
} from '../../lib/validation/qr.ts';
import { generatePublicCode } from '../security/crypto.ts';
import { hubClickRateLimiter } from '../security/rate-limit.ts';
import { recordAuditLog } from './audit.ts';
import { DomainError } from './qr-codes.ts';
import { getDefaultTemplateForCategory } from './templates.ts';
import type { UserProfile } from './users.ts';

interface SeedTagDef {
  tagKey: string;
  label: string;
  sentiment: TagSentiment;
}

const DEFAULT_CATEGORIES: Array<{
  slug: BusinessCategorySlug;
  name: string;
  description: string;
  tags: SeedTagDef[];
  systemPrompt: string;
}> = [
  {
    slug: 'cafe',
    name: 'Cafe',
    description: 'Coffee shops, bakeries, tea houses, and casual espresso bars.',
    tags: [
      { tagKey: 'great_coffee', label: 'Great coffee', sentiment: 'positive' },
      { tagKey: 'fresh_pastries', label: 'Fresh pastries', sentiment: 'positive' },
      { tagKey: 'cozy_ambiance', label: 'Cozy ambiance', sentiment: 'positive' },
      { tagKey: 'friendly_baristas', label: 'Friendly baristas', sentiment: 'positive' },
      { tagKey: 'fast_wifi', label: 'Good Wi-Fi & seating', sentiment: 'positive' },
      { tagKey: 'decent_value', label: 'Fair pricing', sentiment: 'neutral' },
      { tagKey: 'moderate_wait', label: 'Moderate wait time', sentiment: 'neutral' },
      { tagKey: 'slow_service', label: 'Slow counter service', sentiment: 'negative' },
      { tagKey: 'crowded_seating', label: 'Crowded seating', sentiment: 'negative' },
    ],
    systemPrompt: [
      'You are helping a real customer write an authentic Google Review for a cafe.',
      'Rules:',
      '- Never invent menu items, staff names, prices, or experiences not mentioned in the customer inputs.',
      '- Reflect the chosen star rating naturally in tone without exaggerating.',
      '- Keep the draft concise, warm, and natural (2 to 4 sentences).',
      '- If the customer gave no tags, no other detail, and no comments, set status to "needs_more_detail" and ask one short, helpful question.',
      '- Write strictly in the requested output language (English, Hindi in Devanagari, or natural Hinglish).',
    ].join('\n'),
  },
  {
    slug: 'restaurant',
    name: 'Restaurant',
    description: 'Dine-in restaurants, bistros, cloud kitchens, and family dining venues.',
    tags: [
      { tagKey: 'delicious_food', label: 'Delicious food', sentiment: 'positive' },
      { tagKey: 'attentive_staff', label: 'Attentive staff', sentiment: 'positive' },
      { tagKey: 'clean_dining', label: 'Clean dining area', sentiment: 'positive' },
      { tagKey: 'quick_serving', label: 'Prompt serving', sentiment: 'positive' },
      { tagKey: 'great_portions', label: 'Generous portions', sentiment: 'positive' },
      { tagKey: 'standard_wait', label: 'Standard wait time', sentiment: 'neutral' },
      { tagKey: 'average_pricing', label: 'Moderate pricing', sentiment: 'neutral' },
      { tagKey: 'long_wait', label: 'Long wait for food', sentiment: 'negative' },
      { tagKey: 'noisy_room', label: 'Noisy dining room', sentiment: 'negative' },
    ],
    systemPrompt: [
      'You are helping a real diner write an authentic Google Review for a restaurant.',
      'Rules:',
      '- Only reference dishes, service quality, or ambiance grounded in the provided tags and comments.',
      '- Match the tone honestly to the 1-5 star rating.',
      '- Keep the draft natural and believable (2 to 4 sentences), never robotic or spammy.',
      '- If no tags or comments are provided, return status "needs_more_detail" with one gentle follow-up question.',
      '- Output strictly in the selected language (English, Hindi, or Hinglish).',
    ].join('\n'),
  },
  {
    slug: 'hotel',
    name: 'Hotel',
    description: 'Hotels, resorts, homestays, and boutique accommodations.',
    tags: [
      { tagKey: 'spotless_rooms', label: 'Clean & comfortable rooms', sentiment: 'positive' },
      { tagKey: 'helpful_front_desk', label: 'Helpful front desk', sentiment: 'positive' },
      { tagKey: 'smooth_checkin', label: 'Smooth check-in', sentiment: 'positive' },
      { tagKey: 'great_location', label: 'Convenient location', sentiment: 'positive' },
      { tagKey: 'good_breakfast', label: 'Good breakfast', sentiment: 'positive' },
      { tagKey: 'standard_amenities', label: 'Standard amenities', sentiment: 'neutral' },
      { tagKey: 'quiet_stay', label: 'Quiet atmosphere', sentiment: 'neutral' },
      { tagKey: 'checkin_delay', label: 'Check-in delay', sentiment: 'negative' },
      { tagKey: 'maintenance_issue', label: 'Room maintenance issue', sentiment: 'negative' },
    ],
    systemPrompt: [
      'You are helping a guest write an honest, clear Google Review for a hotel or stay.',
      'Rules:',
      '- Strictly use facts from the guest rating, tags, and comments—never fabricate room upgrades or amenities.',
      '- Keep the tone grounded in the 1-5 star rating.',
      '- Keep it concise (2 to 4 sentences) and specific to hospitality.',
      '- If no details were entered, return status "needs_more_detail" with a single short question about their stay.',
      '- Output strictly in the selected language (English, Hindi, or Hinglish).',
    ].join('\n'),
  },
  {
    slug: 'salon',
    name: 'Salon',
    description: 'Hair studios, spas, grooming lounges, and beauty clinics.',
    tags: [
      { tagKey: 'skilled_stylist', label: 'Skilled stylist', sentiment: 'positive' },
      { tagKey: 'hygienic_studio', label: 'Clean & hygienic studio', sentiment: 'positive' },
      { tagKey: 'on_time_appointment', label: 'On-time appointment', sentiment: 'positive' },
      { tagKey: 'great_consultation', label: 'Listened to preferences', sentiment: 'positive' },
      { tagKey: 'relaxing_vibe', label: 'Relaxing experience', sentiment: 'positive' },
      { tagKey: 'fair_rates', label: 'Fair pricing', sentiment: 'neutral' },
      { tagKey: 'busy_schedule', label: 'Busy schedule', sentiment: 'neutral' },
      { tagKey: 'appointment_delay', label: 'Waited past slot time', sentiment: 'negative' },
      { tagKey: 'rushed_service', label: 'Felt rushed', sentiment: 'negative' },
    ],
    systemPrompt: [
      'You are helping a salon or spa client write an authentic Google Review.',
      'Rules:',
      '- Only mention treatments, hygiene, punctuality, or stylist care reflected in the provided inputs.',
      '- Match tone honestly to the star rating without exaggeration.',
      '- Write 2 to 4 natural sentences in the requested language (English, Hindi, or Hinglish).',
      '- If no tags or comments were supplied, return status "needs_more_detail" with one brief follow-up question.',
    ].join('\n'),
  },
  {
    slug: 'retail',
    name: 'Retail',
    description: 'Boutiques, electronics stores, local shops, and showrooms.',
    tags: [
      { tagKey: 'helpful_staff', label: 'Helpful store staff', sentiment: 'positive' },
      { tagKey: 'good_selection', label: 'Great product selection', sentiment: 'positive' },
      { tagKey: 'quality_products', label: 'Good product quality', sentiment: 'positive' },
      { tagKey: 'fast_checkout', label: 'Quick billing & checkout', sentiment: 'positive' },
      { tagKey: 'organized_store', label: 'Clean & organized store', sentiment: 'positive' },
      { tagKey: 'standard_prices', label: 'Reasonable pricing', sentiment: 'neutral' },
      { tagKey: 'billing_queue', label: 'Short billing wait', sentiment: 'neutral' },
      { tagKey: 'out_of_stock', label: 'Item out of stock', sentiment: 'negative' },
      { tagKey: 'slow_billing', label: 'Slow checkout', sentiment: 'negative' },
    ],
    systemPrompt: [
      'You are helping a shopper write a concise, genuine Google Review for a retail store.',
      'Rules:',
      '- Only reference store selection, quality, checkout, or staff behavior provided in the inputs.',
      '- Align sentiment cleanly with the chosen 1-5 star rating.',
      '- Keep the draft natural (2 to 4 sentences) in English, Hindi, or Hinglish as requested.',
      '- If no tags or comments exist, return status "needs_more_detail" and ask one quick question.',
    ].join('\n'),
  },
  {
    slug: 'other',
    name: 'General Business',
    description: 'Clinics, studios, agencies, fitness centers, and local service providers.',
    tags: [
      { tagKey: 'professional_team', label: 'Professional team', sentiment: 'positive' },
      { tagKey: 'clear_communication', label: 'Clear communication', sentiment: 'positive' },
      { tagKey: 'timely_service', label: 'Timely service', sentiment: 'positive' },
      { tagKey: 'clean_space', label: 'Clean & welcoming space', sentiment: 'positive' },
      { tagKey: 'smooth_experience', label: 'Smooth overall experience', sentiment: 'positive' },
      { tagKey: 'fair_pricing', label: 'Transparent pricing', sentiment: 'neutral' },
      { tagKey: 'standard_turnaround', label: 'Standard turnaround', sentiment: 'neutral' },
      { tagKey: 'communication_delay', label: 'Slow follow-up', sentiment: 'negative' },
      { tagKey: 'service_delay', label: 'Service took longer than expected', sentiment: 'negative' },
    ],
    systemPrompt: [
      'You are helping a customer write an honest, clear Google Review for a local business.',
      'Rules:',
      '- Only mention details reflected in the selected tags, other note, or user comments.',
      '- Match the tone fairly to the 1-5 star rating.',
      '- Keep the draft concise (2 to 4 sentences) and natural in English, Hindi, or Hinglish as specified.',
      '- If no tags or comments exist, return status "needs_more_detail" with one brief follow-up question.',
    ].join('\n'),
  },
];

let seedPromise: Promise<void> | null = null;

export async function ensureCatalogSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    try {
      for (const catDef of DEFAULT_CATEGORIES) {
        await db
          .insert(categoryCatalog)
          .values({
            slug: catDef.slug,
            name: catDef.name,
            description: catDef.description,
            isActive: true,
          })
          .onConflictDoNothing({ target: categoryCatalog.slug });

        const [catRow] = await db
          .select()
          .from(categoryCatalog)
          .where(eq(categoryCatalog.slug, catDef.slug))
          .limit(1);

        if (catRow) {
          for (const tagDef of catDef.tags) {
            await db
              .insert(categoryTags)
              .values({
                categoryId: catRow.id,
                tagKey: tagDef.tagKey,
                label: tagDef.label,
                sentiment: tagDef.sentiment,
                isCore: true,
                isActive: true,
                version: 1,
              })
              .onConflictDoNothing({
                target: [categoryTags.categoryId, categoryTags.tagKey, categoryTags.version],
              });
          }
        }

        const templateKey = CATEGORY_PROMPT_KEY_MAP[catDef.slug];
        await db
          .insert(promptTemplates)
          .values({
            categorySlug: catDef.slug,
            templateKey,
            version: 1,
            systemPrompt: catDef.systemPrompt,
            isActive: true,
            createdByUid: 'system-seed',
          })
          .onConflictDoNothing({
            target: [promptTemplates.templateKey, promptTemplates.version],
          });
      }
    } catch (err) {
      seedPromise = null;
      throw err;
    }
  })();
  return seedPromise;
}

export function getCurrentPeriodKey(date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export interface HubLinkInput {
  linkType: HubLinkType;
  label: string;
  description?: string | null;
  destinationUrl: string;
  displayOrder: number;
  isEnabled: boolean;
}

export async function listCategoriesWithTags(includeInactive = false) {
  await ensureCatalogSeeded();
  const categories = await db.select().from(categoryCatalog).orderBy(asc(categoryCatalog.id));
  const tags = includeInactive
    ? await db.select().from(categoryTags).orderBy(asc(categoryTags.id))
    : await db
        .select()
        .from(categoryTags)
        .where(eq(categoryTags.isActive, true))
        .orderBy(asc(categoryTags.id));

  return categories.map((cat) => ({
    ...cat,
    tags: tags.filter((t) => t.categoryId === cat.id),
  }));
}

export async function upsertCategoryAdmin(
  admin: UserProfile,
  input: {
    slug: BusinessCategorySlug;
    name: string;
    description: string;
    isActive: boolean;
  }
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can manage categories.', 403);
  }
  await ensureCatalogSeeded();

  const existing = await db
    .select()
    .from(categoryCatalog)
    .where(eq(categoryCatalog.slug, input.slug))
    .limit(1);

  if (existing[0]) {
    const [updated] = await db
      .update(categoryCatalog)
      .set({
        name: input.name,
        description: input.description,
        isActive: input.isActive,
        updatedAt: new Date(),
      })
      .where(eq(categoryCatalog.id, existing[0].id))
      .returning();

    await recordAuditLog({
      actorUid: admin.uid,
      actorEmail: admin.email,
      action: 'category.update',
      targetType: 'category',
      targetId: updated.slug,
      metadata: { isActive: updated.isActive },
    });
    return updated;
  }

  const [created] = await db.insert(categoryCatalog).values(input).returning();
  return created;
}

export async function createCategoryTagAdmin(
  admin: UserProfile,
  input: {
    categoryId: number;
    tagKey: string;
    label: string;
    sentiment: TagSentiment;
    isCore: boolean;
    isActive: boolean;
  }
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can create experience tags.', 403);
  }
  await ensureCatalogSeeded();

  const cat = await db
    .select()
    .from(categoryCatalog)
    .where(eq(categoryCatalog.id, input.categoryId))
    .limit(1);
  if (!cat[0]) {
    throw new DomainError('Category not found.', 404);
  }

  const existingVersions = await db
    .select({ version: categoryTags.version })
    .from(categoryTags)
    .where(
      and(eq(categoryTags.categoryId, input.categoryId), eq(categoryTags.tagKey, input.tagKey))
    )
    .orderBy(desc(categoryTags.version))
    .limit(1);

  const nextVersion = (existingVersions[0]?.version ?? 0) + 1;

  const [created] = await db
    .insert(categoryTags)
    .values({
      categoryId: input.categoryId,
      tagKey: input.tagKey,
      label: input.label,
      sentiment: input.sentiment,
      isCore: input.isCore,
      isActive: input.isActive,
      version: nextVersion,
    })
    .returning();

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'category_tag.create',
    targetType: 'category_tag',
    targetId: String(created.id),
    metadata: { categoryId: input.categoryId, tagKey: input.tagKey, version: nextVersion },
  });

  return created;
}

export async function updateCategoryTagAdmin(
  admin: UserProfile,
  tagId: number,
  input: {
    label?: string;
    sentiment?: TagSentiment;
    isCore?: boolean;
    isActive?: boolean;
  }
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can update experience tags.', 403);
  }
  const existing = await db
    .select()
    .from(categoryTags)
    .where(eq(categoryTags.id, tagId))
    .limit(1);
  if (!existing[0]) {
    throw new DomainError('Experience tag not found.', 404);
  }

  const [updated] = await db
    .update(categoryTags)
    .set({
      label: input.label ?? existing[0].label,
      sentiment: input.sentiment ?? existing[0].sentiment,
      isCore: input.isCore ?? existing[0].isCore,
      isActive: input.isActive ?? existing[0].isActive,
    })
    .where(eq(categoryTags.id, tagId))
    .returning();

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'category_tag.update',
    targetType: 'category_tag',
    targetId: String(updated.id),
    metadata: { isActive: updated.isActive, label: updated.label },
  });

  return updated;
}

export async function getBusinessUsageSummary(businessId: number, monthlyAiQuota: number) {
  const periodKey = getCurrentPeriodKey();
  const [usage] = await db
    .select()
    .from(businessUsage)
    .where(and(eq(businessUsage.businessId, businessId), eq(businessUsage.periodKey, periodKey)))
    .limit(1);

  const used = usage?.generationCount ?? 0;
  return {
    periodKey,
    used,
    limit: monthlyAiQuota,
    remaining: Math.max(0, monthlyAiQuota - used),
  };
}

export async function getBusinessForOwner(ownerUid: string) {
  await ensureCatalogSeeded();
  const [business] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.ownerUid, ownerUid))
    .orderBy(asc(businesses.id))
    .limit(1);

  if (!business) {
    return null;
  }

  const [links, ownedQrs, usage] = await Promise.all([
    db
      .select()
      .from(businessLinks)
      .where(eq(businessLinks.businessId, business.id))
      .orderBy(asc(businessLinks.displayOrder), asc(businessLinks.id)),
    db
      .select()
      .from(qrCodes)
      .where(eq(qrCodes.ownerUid, ownerUid))
      .orderBy(desc(qrCodes.createdAt))
      .limit(100),
    getBusinessUsageSummary(business.id, business.monthlyAiQuota),
  ]);

  return {
    business,
    links,
    usage,
    qrCodes: ownedQrs,
  };
}

function normalizeLogoUrl(raw?: string | null): string | null {
  const check = validateBusinessLogoInput(raw);
  if (!check.valid) {
    throw new DomainError(check.error ?? 'Invalid business logo.', 400);
  }
  return check.normalizedUrl;
}

function normalizeThemePreset(raw?: string | null): SmartHubThemePreset {
  if (raw && (SMART_HUB_THEME_PRESETS as readonly string[]).includes(raw)) {
    return raw as SmartHubThemePreset;
  }
  return 'obsidian_neon';
}

export async function upsertBusinessForOwner(
  actor: UserProfile,
  input: {
    name: string;
    categorySlug: BusinessCategorySlug;
    branchName?: string | null;
    publicAddress?: string | null;
    openingHours?: string | null;
    contactPhone?: string | null;
    description?: string | null;
    logoUrl?: string | null;
    themePreset?: SmartHubThemePreset;
    isPublished?: boolean;
    preferredLanguages?: ReviewLanguage[];
    aiAssistantEnabled?: boolean;
  }
) {
  await ensureCatalogSeeded();
  const safeLogoUrl = normalizeLogoUrl(input.logoUrl);
  const preferredLanguages =
    input.preferredLanguages && input.preferredLanguages.length > 0
      ? input.preferredLanguages
      : ([...REVIEW_LANGUAGES] as ReviewLanguage[]);

  const [existing] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.ownerUid, actor.uid))
    .orderBy(asc(businesses.id))
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(businesses)
      .set({
        name: input.name,
        categorySlug: input.categorySlug,
        branchName: input.branchName !== undefined ? input.branchName : existing.branchName,
        publicAddress: input.publicAddress !== undefined ? input.publicAddress : existing.publicAddress,
        openingHours: input.openingHours !== undefined ? input.openingHours : existing.openingHours,
        contactPhone: input.contactPhone !== undefined ? input.contactPhone : existing.contactPhone,
        description: input.description !== undefined ? input.description : existing.description,
        logoUrl: input.logoUrl !== undefined ? safeLogoUrl : existing.logoUrl,
        themePreset: input.themePreset ?? normalizeThemePreset(existing.themePreset),
        isPublished: input.isPublished !== undefined ? input.isPublished : existing.isPublished,
        preferredLanguages,
        aiAssistantEnabled:
          input.aiAssistantEnabled !== undefined
            ? input.aiAssistantEnabled
            : existing.aiAssistantEnabled,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, existing.id))
      .returning();

    await recordAuditLog({
      actorUid: actor.uid,
      actorEmail: actor.email,
      action: 'business.update',
      targetType: 'business',
      targetId: String(updated.id),
      metadata: {
        categorySlug: updated.categorySlug,
        name: updated.name,
        isPublished: updated.isPublished,
      },
    });

    return updated;
  }

  const [created] = await db
    .insert(businesses)
    .values({
      ownerUid: actor.uid,
      name: input.name,
      categorySlug: input.categorySlug,
      branchName: input.branchName ?? null,
      publicAddress: input.publicAddress ?? null,
      openingHours: input.openingHours ?? null,
      contactPhone: input.contactPhone ?? null,
      description: input.description ?? null,
      logoUrl: safeLogoUrl,
      themePreset: input.themePreset ?? 'obsidian_neon',
      isPublished: input.isPublished ?? true,
      preferredLanguages,
      aiAssistantEnabled: input.aiAssistantEnabled ?? true,
      monthlyAiQuota: 250,
    })
    .returning();

  await recordAuditLog({
    actorUid: actor.uid,
    actorEmail: actor.email,
    action: 'business.create',
    targetType: 'business',
    targetId: String(created.id),
    metadata: { categorySlug: created.categorySlug, name: created.name },
  });

  return created;
}

export async function listAllBusinessesAdmin() {
  await ensureCatalogSeeded();
  const allBusinesses = await db.select().from(businesses).orderBy(desc(businesses.createdAt));
  if (allBusinesses.length === 0) return [];

  const ids = allBusinesses.map((b) => b.id);
  const periodKey = getCurrentPeriodKey();

  const [allLinks, linkedQrs, usages] = await Promise.all([
    db
      .select()
      .from(businessLinks)
      .where(inArray(businessLinks.businessId, ids))
      .orderBy(asc(businessLinks.displayOrder), asc(businessLinks.id)),
    db
      .select({
        id: qrCodes.id,
        businessId: qrCodes.businessId,
        publicCode: qrCodes.publicCode,
        status: qrCodes.status,
        hubMode: qrCodes.hubMode,
      })
      .from(qrCodes)
      .where(inArray(qrCodes.businessId, ids)),
    db
      .select()
      .from(businessUsage)
      .where(and(inArray(businessUsage.businessId, ids), eq(businessUsage.periodKey, periodKey))),
  ]);

  return allBusinesses.map((biz) => {
    const usageRow = usages.find((u) => u.businessId === biz.id);
    const used = usageRow?.generationCount ?? 0;
    return {
      ...biz,
      links: allLinks.filter((l) => l.businessId === biz.id),
      qrCodes: linkedQrs.filter((q) => q.businessId === biz.id),
      usage: {
        periodKey,
        used,
        limit: biz.monthlyAiQuota,
        remaining: Math.max(0, biz.monthlyAiQuota - used),
      },
    };
  });
}

export async function adminCreateOrUpdateBusiness(
  admin: UserProfile,
  businessId: number | null,
  input: {
    name?: string;
    categorySlug?: BusinessCategorySlug;
    branchName?: string | null;
    publicAddress?: string | null;
    openingHours?: string | null;
    contactPhone?: string | null;
    description?: string | null;
    logoUrl?: string | null;
    themePreset?: SmartHubThemePreset;
    isPublished?: boolean;
    preferredLanguages?: ReviewLanguage[];
    aiAssistantEnabled?: boolean;
    monthlyAiQuota?: number;
    ownerUid?: string;
  }
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can manage tenant businesses.', 403);
  }
  await ensureCatalogSeeded();
  const safeLogoUrl = normalizeLogoUrl(input.logoUrl);

  if (businessId !== null) {
    const [existing] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, businessId))
      .limit(1);
    if (!existing) {
      throw new DomainError('Business not found.', 404);
    }

    const [updated] = await db
      .update(businesses)
      .set({
        name: input.name ?? existing.name,
        categorySlug: input.categorySlug ?? existing.categorySlug,
        branchName: input.branchName !== undefined ? input.branchName : existing.branchName,
        publicAddress: input.publicAddress !== undefined ? input.publicAddress : existing.publicAddress,
        openingHours: input.openingHours !== undefined ? input.openingHours : existing.openingHours,
        contactPhone: input.contactPhone !== undefined ? input.contactPhone : existing.contactPhone,
        description: input.description !== undefined ? input.description : existing.description,
        logoUrl: input.logoUrl !== undefined ? safeLogoUrl : existing.logoUrl,
        themePreset: input.themePreset ?? normalizeThemePreset(existing.themePreset),
        isPublished: input.isPublished !== undefined ? input.isPublished : existing.isPublished,
        preferredLanguages: input.preferredLanguages ?? existing.preferredLanguages,
        aiAssistantEnabled: input.aiAssistantEnabled ?? existing.aiAssistantEnabled,
        monthlyAiQuota: input.monthlyAiQuota ?? existing.monthlyAiQuota,
        ownerUid: input.ownerUid ?? existing.ownerUid,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, businessId))
      .returning();

    await recordAuditLog({
      actorUid: admin.uid,
      actorEmail: admin.email,
      action: 'admin.business_update',
      targetType: 'business',
      targetId: String(updated.id),
      metadata: {
        categorySlug: updated.categorySlug,
        monthlyAiQuota: updated.monthlyAiQuota,
        aiAssistantEnabled: updated.aiAssistantEnabled,
        isPublished: updated.isPublished,
        themePreset: updated.themePreset,
      },
    });
    return updated;
  }

  if (!input.name || !input.categorySlug) {
    throw new DomainError('Business name and category are required.', 400);
  }

  const [created] = await db
    .insert(businesses)
    .values({
      ownerUid: input.ownerUid || admin.uid,
      name: input.name,
      categorySlug: input.categorySlug,
      branchName: input.branchName ?? null,
      publicAddress: input.publicAddress ?? null,
      openingHours: input.openingHours ?? null,
      contactPhone: input.contactPhone ?? null,
      description: input.description ?? null,
      logoUrl: safeLogoUrl,
      themePreset: input.themePreset ?? 'obsidian_neon',
      isPublished: input.isPublished ?? true,
      preferredLanguages: input.preferredLanguages ?? [...REVIEW_LANGUAGES],
      aiAssistantEnabled: input.aiAssistantEnabled ?? true,
      monthlyAiQuota: input.monthlyAiQuota ?? 250,
    })
    .returning();

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_create',
    targetType: 'business',
    targetId: String(created.id),
    metadata: { categorySlug: created.categorySlug, name: created.name },
  });

  return created;
}

export async function getBusinessAdminDetail(admin: UserProfile, businessId: number) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can access full business Smart Hub details.', 403);
  }
  await ensureCatalogSeeded();
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!biz) {
    throw new DomainError('Business not found.', 404);
  }

  const [links, linkedQrs, usage] = await Promise.all([
    db
      .select()
      .from(businessLinks)
      .where(eq(businessLinks.businessId, businessId))
      .orderBy(asc(businessLinks.displayOrder), asc(businessLinks.id)),
    db
      .select()
      .from(qrCodes)
      .where(eq(qrCodes.businessId, businessId))
      .orderBy(desc(qrCodes.createdAt)),
    getBusinessUsageSummary(businessId, biz.monthlyAiQuota),
  ]);

  return {
    business: biz,
    links,
    qrCodes: linkedQrs,
    usage,
  };
}

export async function replaceBusinessLinksAdmin(
  admin: UserProfile,
  businessId: number,
  links: HubLinkInput[]
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can modify Smart Hub destination links.', 403);
  }
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!biz) {
    throw new DomainError('Business not found.', 404);
  }

  const normalizedLinks = links.map((link, idx) => {
    const check = validateHubLinkUrl(link.linkType, link.destinationUrl);
    if (!check.valid || !check.normalizedUrl) {
      throw new DomainError(`Link "${link.label}": ${check.error ?? 'Invalid URL.'}`, 400);
    }
    return {
      businessId,
      linkType: link.linkType,
      label: link.label.trim(),
      description: link.description?.trim() || null,
      destinationUrl: check.normalizedUrl,
      displayOrder: link.displayOrder ?? idx,
      isEnabled: link.isEnabled,
    };
  });

  const saved = await db.transaction(async (tx) => {
    await tx.delete(businessLinks).where(eq(businessLinks.businessId, businessId));
    const inserted =
      normalizedLinks.length === 0
        ? []
        : await tx.insert(businessLinks).values(normalizedLinks).returning();
    await tx
      .update(businesses)
      .set({ updatedAt: new Date() })
      .where(eq(businesses.id, businessId));
    return inserted;
  });

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_links_replace',
    targetType: 'business',
    targetId: String(businessId),
    metadata: { linkCount: saved.length },
  });

  return saved;
}

export async function createBusinessLinkAdmin(
  admin: UserProfile,
  businessId: number,
  input: HubLinkInput
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can add Smart Hub links.', 403);
  }
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!biz) {
    throw new DomainError('Business not found.', 404);
  }
  const check = validateHubLinkUrl(input.linkType, input.destinationUrl);
  if (!check.valid || !check.normalizedUrl) {
    throw new DomainError(check.error ?? 'Invalid destination URL.', 400);
  }

  const existing = await db
    .select({ displayOrder: businessLinks.displayOrder })
    .from(businessLinks)
    .where(eq(businessLinks.businessId, businessId))
    .orderBy(desc(businessLinks.displayOrder))
    .limit(1);

  const nextOrder =
    input.displayOrder !== undefined && input.displayOrder > 0
      ? input.displayOrder
      : (existing[0]?.displayOrder ?? -1) + 1;

  const [created] = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(businessLinks)
      .values({
        businessId,
        linkType: input.linkType,
        label: input.label.trim(),
        description: input.description?.trim() || null,
        destinationUrl: check.normalizedUrl!,
        displayOrder: nextOrder,
        isEnabled: input.isEnabled ?? true,
      })
      .returning();
    await tx
      .update(businesses)
      .set({ updatedAt: new Date() })
      .where(eq(businesses.id, businessId));
    return inserted;
  });

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_link_create',
    targetType: 'business_link',
    targetId: String(created.id),
    metadata: { businessId, linkType: created.linkType, label: created.label },
  });

  return created;
}

export async function updateBusinessLinkAdmin(
  admin: UserProfile,
  businessId: number,
  linkId: number,
  input: Partial<HubLinkInput>
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can update Smart Hub links.', 403);
  }
  const [existing] = await db
    .select()
    .from(businessLinks)
    .where(and(eq(businessLinks.id, linkId), eq(businessLinks.businessId, businessId)))
    .limit(1);

  if (!existing) {
    throw new DomainError('Business link not found.', 404);
  }

  const nextType = (input.linkType ?? existing.linkType) as HubLinkType;
  const rawUrl = input.destinationUrl ?? existing.destinationUrl;
  const check = validateHubLinkUrl(nextType, rawUrl);
  if (!check.valid || !check.normalizedUrl) {
    throw new DomainError(check.error ?? 'Invalid destination URL.', 400);
  }

  const [updated] = await db.transaction(async (tx) => {
    const rows = await tx
      .update(businessLinks)
      .set({
        linkType: nextType,
        label: input.label !== undefined ? input.label.trim() : existing.label,
        description:
          input.description !== undefined ? input.description?.trim() || null : existing.description,
        destinationUrl: check.normalizedUrl!,
        displayOrder: input.displayOrder ?? existing.displayOrder,
        isEnabled: input.isEnabled ?? existing.isEnabled,
        updatedAt: new Date(),
      })
      .where(and(eq(businessLinks.id, linkId), eq(businessLinks.businessId, businessId)))
      .returning();
    await tx
      .update(businesses)
      .set({ updatedAt: new Date() })
      .where(eq(businesses.id, businessId));
    return rows;
  });

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_link_update',
    targetType: 'business_link',
    targetId: String(updated.id),
    metadata: {
      businessId,
      linkType: updated.linkType,
      isEnabled: updated.isEnabled,
    },
  });

  return updated;
}

export async function deleteBusinessLinkAdmin(
  admin: UserProfile,
  businessId: number,
  linkId: number
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can delete Smart Hub links.', 403);
  }
  const deleted = await db.transaction(async (tx) => {
    const rows = await tx
      .delete(businessLinks)
      .where(and(eq(businessLinks.id, linkId), eq(businessLinks.businessId, businessId)))
      .returning();
    if (rows.length > 0) {
      await tx
        .update(businesses)
        .set({ updatedAt: new Date() })
        .where(eq(businesses.id, businessId));
    }
    return rows;
  });

  if (deleted.length === 0) {
    throw new DomainError('Business link not found.', 404);
  }

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_link_delete',
    targetType: 'business_link',
    targetId: String(linkId),
    metadata: { businessId, label: deleted[0].label, linkType: deleted[0].linkType },
  });

  return { deleted: true, id: linkId };
}

export async function reorderBusinessLinksAdmin(
  admin: UserProfile,
  businessId: number,
  linkIds: number[]
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can reorder Smart Hub links.', 403);
  }
  const existing = await db
    .select({ id: businessLinks.id })
    .from(businessLinks)
    .where(eq(businessLinks.businessId, businessId));

  const existingIdSet = new Set(existing.map((r) => r.id));
  const uniqueRequested = Array.from(new Set(linkIds));
  if (
    uniqueRequested.length !== existing.length ||
    !uniqueRequested.every((id) => existingIdSet.has(id))
  ) {
    throw new DomainError('Reorder list must include every link belonging to this business.', 400);
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < uniqueRequested.length; i++) {
      await tx
        .update(businessLinks)
        .set({ displayOrder: i, updatedAt: new Date() })
        .where(and(eq(businessLinks.id, uniqueRequested[i]), eq(businessLinks.businessId, businessId)));
    }
    await tx
      .update(businesses)
      .set({ updatedAt: new Date() })
      .where(eq(businesses.id, businessId));
  });

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_links_reorder',
    targetType: 'business',
    targetId: String(businessId),
    metadata: { orderCount: uniqueRequested.length },
  });

  return db
    .select()
    .from(businessLinks)
    .where(eq(businessLinks.businessId, businessId))
    .orderBy(asc(businessLinks.displayOrder), asc(businessLinks.id));
}

export async function linkQrCodesToBusinessAdmin(
  admin: UserProfile,
  businessId: number,
  qrCodeIds: number[],
  hubMode = true
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can link QR codes to businesses.', 403);
  }
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!biz) {
    throw new DomainError('Business not found.', 404);
  }
  if (qrCodeIds.length === 0) return [];

  const updated = await db
    .update(qrCodes)
    .set({
      businessId: biz.id,
      ownerUid: biz.ownerUid,
      businessName: biz.name,
      hubMode,
      status: 'active',
      updatedAt: new Date(),
    })
    .where(inArray(qrCodes.id, qrCodeIds))
    .returning();

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_link_qrs',
    targetType: 'business',
    targetId: String(businessId),
    metadata: { qrCodeIds, hubMode },
  });

  return updated;
}

export async function generateQrForBusinessAdmin(
  admin: UserProfile,
  businessId: number,
  options?: { category?: QrCategory; destinationLabel?: string | null }
) {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can generate business Smart Hub QR codes.', 403);
  }
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!biz) {
    throw new DomainError('Business not found.', 404);
  }

  const category = options?.category ?? 'google_review';
  const defaultTpl = await getDefaultTemplateForCategory(category);

  const created = await db.transaction(async (tx) => {
    let publicCode = generatePublicCode(8);
    for (let attempt = 0; attempt < 8; attempt++) {
      const conflict = await tx
        .select({ id: qrCodes.id })
        .from(qrCodes)
        .where(eq(qrCodes.publicCode, publicCode))
        .limit(1);
      if (conflict.length === 0) break;
      publicCode = generatePublicCode(8);
    }

    const [inserted] = await tx
      .insert(qrCodes)
      .values({
        publicCode,
        category,
        platform: null,
        ownerUid: biz.ownerUid,
        businessId: biz.id,
        hubMode: true,
        createdByUid: admin.uid,
        templateId: defaultTpl?.id ?? null,
        status: 'active',
        destinationUrl: null,
        destinationLabel: options?.destinationLabel?.trim() || 'Smart Hub',
        businessName: biz.name,
        configuredByUid: admin.uid,
        configuredAt: new Date(),
      })
      .returning();

    return inserted;
  });

  await recordAuditLog({
    actorUid: admin.uid,
    actorEmail: admin.email,
    action: 'admin.business_generate_qr',
    targetType: 'qr_code',
    targetId: created.publicCode,
    metadata: { businessId: biz.id, hubMode: true },
  });

  return created;
}

export interface PublicSmartHubPayload {
  found: boolean;
  publicCode: string;
  status: QrStatus | 'unpublished' | 'not_found';
  qrCategory?: QrCategory;
  hubMode: boolean;
  isPreview?: boolean;
  business: {
    name: string;
    categorySlug: BusinessCategorySlug;
    categoryName: string;
    branchName: string | null;
    publicAddress: string | null;
    openingHours: string | null;
    contactPhone: string | null;
    description: string | null;
    logoUrl: string | null;
    themePreset: SmartHubThemePreset;
    isPublished?: boolean;
    preferredLanguages: ReviewLanguage[];
    aiAssistantEnabled: boolean;
  } | null;
  links: Array<{
    id: number;
    linkType: HubLinkType;
    label: string;
    description: string | null;
    destinationUrl: string;
    displayOrder: number;
    isEnabled?: boolean;
  }>;
  googleReviewUrl: string | null;
  tags: Array<{
    id: number;
    tagKey: string;
    label: string;
    sentiment: TagSentiment;
  }>;
}

export async function getBusinessAdminPreview(
  admin: UserProfile,
  businessId: number
): Promise<PublicSmartHubPayload> {
  if (admin.role !== 'admin') {
    throw new DomainError('Only Super Admin can preview unpublished business Smart Hubs.', 403);
  }
  await ensureCatalogSeeded();
  const [businessRow] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1);

  if (!businessRow) {
    throw new DomainError('Business not found.', 404);
  }

  const categorySlug: BusinessCategorySlug = (BUSINESS_CATEGORIES as readonly string[]).includes(
    businessRow.categorySlug
  )
    ? (businessRow.categorySlug as BusinessCategorySlug)
    : 'other';

  const [catRow, rawLinks, linkedQrs] = await Promise.all([
    db.select().from(categoryCatalog).where(eq(categoryCatalog.slug, categorySlug)).limit(1),
    db
      .select({
        id: businessLinks.id,
        linkType: businessLinks.linkType,
        label: businessLinks.label,
        description: businessLinks.description,
        destinationUrl: businessLinks.destinationUrl,
        displayOrder: businessLinks.displayOrder,
        isEnabled: businessLinks.isEnabled,
      })
      .from(businessLinks)
      .where(eq(businessLinks.businessId, businessRow.id))
      .orderBy(asc(businessLinks.displayOrder), asc(businessLinks.id)),
    db
      .select({ publicCode: qrCodes.publicCode })
      .from(qrCodes)
      .where(eq(qrCodes.businessId, businessRow.id))
      .limit(1),
  ]);

  const activeTags = catRow[0]
    ? await db
        .select({
          id: categoryTags.id,
          tagKey: categoryTags.tagKey,
          label: categoryTags.label,
          sentiment: categoryTags.sentiment,
        })
        .from(categoryTags)
        .where(and(eq(categoryTags.categoryId, catRow[0].id), eq(categoryTags.isActive, true)))
        .orderBy(asc(categoryTags.id))
    : [];

  const googleReviewLink = rawLinks.find((l) => l.linkType === 'google_review' && l.isEnabled);

  return {
    found: true,
    publicCode: linkedQrs[0]?.publicCode ?? 'PREVIEW01',
    status: businessRow.isPublished ? 'active' : 'unpublished',
    hubMode: true,
    isPreview: true,
    business: {
      name: businessRow.name,
      categorySlug,
      categoryName: catRow[0]?.name ?? BUSINESS_CATEGORY_LABELS[categorySlug],
      branchName: businessRow.branchName,
      publicAddress: businessRow.publicAddress,
      openingHours: businessRow.openingHours,
      contactPhone: businessRow.contactPhone,
      description: businessRow.description,
      logoUrl: businessRow.logoUrl,
      themePreset: normalizeThemePreset(businessRow.themePreset),
      isPublished: businessRow.isPublished,
      preferredLanguages: (businessRow.preferredLanguages?.filter((l) =>
        (REVIEW_LANGUAGES as readonly string[]).includes(l)
      ) as ReviewLanguage[]) ?? ['en', 'hi', 'hinglish'],
      aiAssistantEnabled: businessRow.aiAssistantEnabled,
    },
    links: rawLinks.map((l) => ({
      ...l,
      linkType: l.linkType as HubLinkType,
    })),
    googleReviewUrl: googleReviewLink?.destinationUrl ?? null,
    tags: activeTags.map((t) => ({
      ...t,
      sentiment: t.sentiment as TagSentiment,
    })),
  };
}

export async function getPublicSmartHubByCode(code: string): Promise<PublicSmartHubPayload> {
  await ensureCatalogSeeded();
  const normalized = code.trim().toUpperCase();

  const [qr] = await db
    .select()
    .from(qrCodes)
    .where(eq(qrCodes.publicCode, normalized))
    .limit(1);

  if (!qr) {
    return {
      found: false,
      publicCode: normalized,
      status: 'not_found',
      hubMode: false,
      business: null,
      links: [],
      googleReviewUrl: null,
      tags: [],
    };
  }

  if (qr.status !== 'active') {
    return {
      found: true,
      publicCode: qr.publicCode,
      status: qr.status as QrStatus,
      qrCategory: qr.category as QrCategory,
      hubMode: Boolean(qr.hubMode || qr.businessId),
      business: null,
      links: [],
      googleReviewUrl: null,
      tags: [],
    };
  }

  let businessRow = null;
  if (qr.businessId) {
    const [foundBiz] = await db
      .select()
      .from(businesses)
      .where(eq(businesses.id, qr.businessId))
      .limit(1);
    businessRow = foundBiz ?? null;
  }

  if (businessRow && !businessRow.isPublished) {
    return {
      found: true,
      publicCode: qr.publicCode,
      status: 'unpublished',
      qrCategory: qr.category as QrCategory,
      hubMode: Boolean(qr.hubMode || qr.businessId),
      business: null,
      links: [],
      googleReviewUrl: null,
      tags: [],
    };
  }

  const categorySlug: BusinessCategorySlug =
    businessRow && (BUSINESS_CATEGORIES as readonly string[]).includes(businessRow.categorySlug)
      ? (businessRow.categorySlug as BusinessCategorySlug)
      : 'other';

  const [catRow] = await db
    .select()
    .from(categoryCatalog)
    .where(eq(categoryCatalog.slug, categorySlug))
    .limit(1);

  const activeTags = catRow
    ? await db
        .select({
          id: categoryTags.id,
          tagKey: categoryTags.tagKey,
          label: categoryTags.label,
          sentiment: categoryTags.sentiment,
        })
        .from(categoryTags)
        .where(and(eq(categoryTags.categoryId, catRow.id), eq(categoryTags.isActive, true)))
        .orderBy(asc(categoryTags.id))
    : [];

  const rawLinks = businessRow
    ? await db
        .select({
          id: businessLinks.id,
          linkType: businessLinks.linkType,
          label: businessLinks.label,
          description: businessLinks.description,
          destinationUrl: businessLinks.destinationUrl,
          displayOrder: businessLinks.displayOrder,
        })
        .from(businessLinks)
        .where(and(eq(businessLinks.businessId, businessRow.id), eq(businessLinks.isEnabled, true)))
        .orderBy(asc(businessLinks.displayOrder), asc(businessLinks.id))
    : [];

  const googleReviewLink = rawLinks.find((l) => l.linkType === 'google_review');
  const googleReviewUrl =
    googleReviewLink?.destinationUrl ??
    (qr.category === 'google_review' ? qr.destinationUrl : null);

  return {
    found: true,
    publicCode: qr.publicCode,
    status: qr.status as QrStatus,
    qrCategory: qr.category as QrCategory,
    hubMode: Boolean(qr.hubMode || qr.businessId),
    business: {
      name: businessRow?.name ?? qr.businessName ?? qr.destinationLabel ?? 'Local Business',
      categorySlug,
      categoryName: catRow?.name ?? BUSINESS_CATEGORY_LABELS[categorySlug],
      branchName: businessRow?.branchName ?? null,
      publicAddress: businessRow?.publicAddress ?? null,
      openingHours: businessRow?.openingHours ?? null,
      contactPhone: businessRow?.contactPhone ?? null,
      description: businessRow?.description ?? null,
      logoUrl: businessRow?.logoUrl ?? null,
      themePreset: normalizeThemePreset(businessRow?.themePreset),
      preferredLanguages: (businessRow?.preferredLanguages?.filter((l) =>
        (REVIEW_LANGUAGES as readonly string[]).includes(l)
      ) as ReviewLanguage[]) ?? ['en', 'hi', 'hinglish'],
      aiAssistantEnabled: businessRow ? businessRow.aiAssistantEnabled : true,
    },
    links: rawLinks.map((l) => ({
      ...l,
      linkType: l.linkType as HubLinkType,
    })),
    googleReviewUrl,
    tags: activeTags.map((t) => ({
      ...t,
      sentiment: t.sentiment as TagSentiment,
    })),
  };
}

function classifyClickDevice(userAgent?: string): string {
  const ua = (userAgent || '').toLowerCase();
  if (/ipad|tablet|playbook|silk/.test(ua)) return 'tablet';
  if (/mobi|android|iphone|ipod/.test(ua)) return 'mobile';
  if (/mozilla|chrome|safari|firefox|edg/.test(ua)) return 'desktop';
  return 'other';
}

function isAutomatedCrawler(userAgent?: string): boolean {
  const ua = (userAgent || '').toLowerCase();
  return /bot|crawler|spider|headless|slurp|bingpreview|curl|wget|python-requests/.test(ua);
}

export async function recordPublicHubLinkClick(params: {
  code: string;
  linkId: number;
  userAgent?: string;
  clientIp: string;
}) {
  const normalized = params.code.trim().toUpperCase();
  const limit = hubClickRateLimiter.consume(`${params.clientIp}:${normalized}`);
  if (!limit.allowed) {
    throw new DomainError('Click tracking rate limit exceeded.', 429);
  }

  if (isAutomatedCrawler(params.userAgent)) {
    return { recorded: false };
  }

  const [qr] = await db
    .select()
    .from(qrCodes)
    .where(eq(qrCodes.publicCode, normalized))
    .limit(1);

  if (!qr || qr.status !== 'active' || !qr.businessId) {
    return { recorded: false };
  }

  const [biz] = await db
    .select({ id: businesses.id, isPublished: businesses.isPublished })
    .from(businesses)
    .where(eq(businesses.id, qr.businessId))
    .limit(1);

  if (!biz || !biz.isPublished) {
    return { recorded: false };
  }

  const [link] = await db
    .select({
      id: businessLinks.id,
      businessId: businessLinks.businessId,
      linkType: businessLinks.linkType,
      isEnabled: businessLinks.isEnabled,
    })
    .from(businessLinks)
    .where(
      and(
        eq(businessLinks.id, params.linkId),
        eq(businessLinks.businessId, biz.id),
        eq(businessLinks.isEnabled, true)
      )
    )
    .limit(1);

  if (!link) {
    return { recorded: false };
  }

  await db.transaction(async (tx) => {
    await tx
      .update(businessLinks)
      .set({ clickCount: sql`${businessLinks.clickCount} + 1` })
      .where(eq(businessLinks.id, link.id));
    await tx.insert(businessLinkClicks).values({
      businessId: biz.id,
      businessLinkId: link.id,
      qrCodeId: qr.id,
      linkType: link.linkType,
      deviceType: classifyClickDevice(params.userAgent),
    });
  });

  return { recorded: true };
}

export async function getBusinessHubAnalytics(
  requester: UserProfile,
  businessId: number | null,
  days = 14
) {
  const windowDays = Math.min(90, Math.max(7, days));
  const [biz] =
    businessId !== null
      ? await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1)
      : await db
          .select()
          .from(businesses)
          .where(eq(businesses.ownerUid, requester.uid))
          .orderBy(asc(businesses.id))
          .limit(1);

  if (!biz) {
    throw new DomainError('Business profile not found.', 404);
  }
  if (requester.role !== 'admin' && biz.ownerUid !== requester.uid) {
    throw new DomainError('You do not have permission to view analytics for this business.', 403);
  }

  const startDate = new Date();
  startDate.setUTCHours(0, 0, 0, 0);
  startDate.setUTCDate(startDate.getUTCDate() - (windowDays - 1));

  const [bizQrs, bizLinks, clickEvents] = await Promise.all([
    db.select().from(qrCodes).where(eq(qrCodes.businessId, biz.id)),
    db
      .select()
      .from(businessLinks)
      .where(eq(businessLinks.businessId, biz.id))
      .orderBy(asc(businessLinks.displayOrder), asc(businessLinks.id)),
    db
      .select()
      .from(businessLinkClicks)
      .where(
        and(eq(businessLinkClicks.businessId, biz.id), gte(businessLinkClicks.clickedAt, startDate))
      )
      .orderBy(desc(businessLinkClicks.clickedAt)),
  ]);

  const qrIds = bizQrs.map((q) => q.id);
  const scanEvents =
    qrIds.length > 0
      ? await db
          .select()
          .from(qrScanEvents)
          .where(and(inArray(qrScanEvents.qrCodeId, qrIds), gte(qrScanEvents.scannedAt, startDate)))
      : [];

  const dailyMap = new Map<string, { visits: number; clicks: number }>();
  for (let i = 0; i < windowDays; i++) {
    const d = new Date(startDate);
    d.setUTCDate(startDate.getUTCDate() + i);
    dailyMap.set(d.toISOString().slice(0, 10), { visits: 0, clicks: 0 });
  }

  for (const s of scanEvents) {
    const key = s.scannedAt.toISOString().slice(0, 10);
    const entry = dailyMap.get(key);
    if (entry) entry.visits += 1;
  }
  for (const c of clickEvents) {
    const key = c.clickedAt.toISOString().slice(0, 10);
    const entry = dailyMap.get(key);
    if (entry) entry.clicks += 1;
  }

  const typeMap = new Map<HubLinkType, number>();
  const linkWindowMap = new Map<number, number>();
  const qrWindowClickMap = new Map<number, number>();

  for (const c of clickEvents) {
    const lt = c.linkType as HubLinkType;
    typeMap.set(lt, (typeMap.get(lt) ?? 0) + 1);
    if (c.businessLinkId) {
      linkWindowMap.set(c.businessLinkId, (linkWindowMap.get(c.businessLinkId) ?? 0) + 1);
    }
    if (c.qrCodeId) {
      qrWindowClickMap.set(c.qrCodeId, (qrWindowClickMap.get(c.qrCodeId) ?? 0) + 1);
    }
  }

  const totalVisitsAllTime = bizQrs.reduce((sum, q) => sum + q.scanCount, 0);
  const totalClicksAllTime = bizLinks.reduce((sum, l) => sum + l.clickCount, 0);

  return {
    days: windowDays,
    totalVisitsAllTime,
    totalVisitsInWindow: scanEvents.length,
    totalClicksAllTime,
    totalClicksInWindow: clickEvents.length,
    clicksByLinkType: Array.from(typeMap.entries()).map(([linkType, clicks]) => ({
      linkType,
      clicks,
    })),
    clicksByLink: bizLinks.map((l) => ({
      linkId: l.id,
      label: l.label,
      linkType: l.linkType as HubLinkType,
      isEnabled: l.isEnabled,
      totalClicks: l.clickCount,
      windowClicks: linkWindowMap.get(l.id) ?? 0,
    })),
    visitsByQr: bizQrs.map((q) => ({
      qrId: q.id,
      publicCode: q.publicCode,
      status: q.status as QrStatus,
      totalVisits: q.scanCount,
      windowClicks: qrWindowClickMap.get(q.id) ?? 0,
    })),
    dailySeries: Array.from(dailyMap.entries()).map(([date, val]) => ({
      date,
      visits: val.visits,
      clicks: val.clicks,
    })),
  };
}

export async function getCategoryTagsCountBySlug(slug: BusinessCategorySlug): Promise<number> {
  await ensureCatalogSeeded();
  const [cat] = await db
    .select({ id: categoryCatalog.id })
    .from(categoryCatalog)
    .where(eq(categoryCatalog.slug, slug))
    .limit(1);
  if (!cat) return 0;
  const [row] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(categoryTags)
    .where(and(eq(categoryTags.categoryId, cat.id), eq(categoryTags.isActive, true)));
  return row?.cnt ?? 0;
}
