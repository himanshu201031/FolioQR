import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface TemplateThemeConfig {
  backgroundHex: string;
  accentHex: string;
  textHex: string;
  mutedTextHex: string;
  borderHex: string;
  layoutVariant: 'sticker' | 'tent' | 'counter' | 'poster' | 'card';
  cardImageVariant?: 'white_review_card' | 'black_review_card';
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  role: text('role').notNull().default('customer'), // always 'customer'; admins live in the admins table
  passwordHash: text('password_hash'), // scrypt "salt:hash"; null for Google-only accounts
  googleSub: text('google_sub').unique(), // Google account ID once linked
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Console administrators. Being an admin means having a row here; there is no self-service sign-up.
export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  passwordHash: text('password_hash').notNull(), // scrypt "salt:hash"
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessions = pgTable(
  'sessions',
  {
    id: serial('id').primaryKey(),
    tokenHash: text('token_hash').notNull().unique(), // SHA-256 of the cookie token
    userUid: text('user_uid').notNull(), // users.uid or admins.uid
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_sessions_user_uid').on(table.userUid)]
);

export const businesses = pgTable(
  'businesses',
  {
    id: serial('id').primaryKey(),
    ownerUid: text('owner_uid').notNull(),
    name: text('name').notNull(),
    categorySlug: text('category_slug').notNull().default('other'), // 'cafe' | 'restaurant' | 'hotel' | 'salon' | 'retail' | 'other'
    branchName: text('branch_name'),
    publicAddress: text('public_address'),
    openingHours: text('opening_hours'),
    contactPhone: text('contact_phone'),
    description: text('description'),
    logoUrl: text('logo_url'),
    themePreset: text('theme_preset').notNull().default('obsidian_neon'), // 'obsidian_neon' | 'crisp_light' | 'warm_espresso' | 'emerald_slate'
    isPublished: boolean('is_published').notNull().default(true),
    preferredLanguages: jsonb('preferred_languages')
      .$type<string[]>()
      .notNull()
      .default(['en', 'hi', 'hinglish']),
    aiAssistantEnabled: boolean('ai_assistant_enabled').notNull().default(true),
    monthlyAiQuota: integer('monthly_ai_quota').notNull().default(250),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_businesses_owner_uid').on(table.ownerUid),
    index('idx_businesses_category_slug').on(table.categorySlug),
  ]
);

export const businessLinks = pgTable(
  'business_links',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    linkType: text('link_type').notNull(), // 'google_review' | 'whatsapp' | 'instagram' | 'facebook' | 'website' | 'menu' | 'booking' | 'maps' | 'youtube' | 'linkedin' | 'custom'
    label: text('label').notNull(),
    description: text('description'),
    destinationUrl: text('destination_url').notNull(),
    displayOrder: integer('display_order').notNull().default(0),
    isEnabled: boolean('is_enabled').notNull().default(true),
    clickCount: integer('click_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_business_links_business_id').on(table.businessId),
    index('idx_business_links_type').on(table.linkType),
  ]
);

export const businessLinkClicks = pgTable(
  'business_link_clicks',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    businessLinkId: integer('business_link_id').references(() => businessLinks.id, {
      onDelete: 'set null',
    }),
    qrCodeId: integer('qr_code_id').references(() => qrCodes.id, { onDelete: 'set null' }),
    linkType: text('link_type').notNull(),
    deviceType: text('device_type').notNull(),
    clickedAt: timestamp('clicked_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_link_clicks_business_id').on(table.businessId),
    index('idx_link_clicks_link_id').on(table.businessLinkId),
    index('idx_link_clicks_clicked_at').on(table.clickedAt),
  ]
);

export const qrBatches = pgTable('qr_batches', {
  id: serial('id').primaryKey(),
  batchCode: text('batch_code').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'google_review' | 'social_media' | 'custom_url'
  orderReference: text('order_reference'),
  quantityRequested: integer('quantity_requested').notNull(),
  quantityCreated: integer('quantity_created').notNull(),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const qrTemplates = pgTable('qr_templates', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  compatibleCategories: jsonb('compatible_categories').$type<string[]>().notNull(),
  widthMm: integer('width_mm').notNull(),
  heightMm: integer('height_mm').notNull(),
  qrXMm: integer('qr_x_mm').notNull(),
  qrYMm: integer('qr_y_mm').notNull(),
  qrSizeMm: integer('qr_size_mm').notNull(),
  titleText: text('title_text').notNull(),
  subtitleText: text('subtitle_text').notNull(),
  ctaText: text('cta_text').notNull(),
  themeConfig: jsonb('theme_config').$type<TemplateThemeConfig>().notNull(),
  version: integer('version').notNull().default(1),
  isPublished: boolean('is_published').notNull().default(true),
  hasBleedMarks: boolean('has_bleed_marks').notNull().default(false),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const qrCodes = pgTable(
  'qr_codes',
  {
    id: serial('id').primaryKey(),
    publicCode: text('public_code').notNull().unique(),
    category: text('category').notNull(), // 'google_review' | 'social_media' | 'custom_url'
    platform: text('platform'), // optional social media platform
    ownerUid: text('owner_uid'), // users.uid of assigned/owning customer
    businessId: integer('business_id').references(() => businesses.id, { onDelete: 'set null' }),
    hubMode: boolean('hub_mode').notNull().default(false),
    createdByUid: text('created_by_uid').notNull(),
    batchId: integer('batch_id').references(() => qrBatches.id, { onDelete: 'set null' }),
    templateId: integer('template_id').references(() => qrTemplates.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('unconfigured'), // 'unconfigured' | 'unclaimed' | 'active' | 'disabled' | 'archived' | 'revoked' | 'expired'
    destinationUrl: text('destination_url'),
    destinationLabel: text('destination_label'),
    businessName: text('business_name'),
    configuredByUid: text('configured_by_uid'),
    configuredAt: timestamp('configured_at'),
    scanCount: integer('scan_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_qr_codes_owner_uid').on(table.ownerUid),
    index('idx_qr_codes_business_id').on(table.businessId),
    index('idx_qr_codes_category').on(table.category),
    index('idx_qr_codes_status').on(table.status),
  ]
);

export const activationCredentials = pgTable(
  'activation_credentials',
  {
    id: serial('id').primaryKey(),
    qrCodeId: integer('qr_code_id')
      .references(() => qrCodes.id, { onDelete: 'cascade' })
      .notNull(),
    secretHash: text('secret_hash').notNull(),
    hint: text('hint').notNull(),
    expiresAt: timestamp('expires_at'),
    usedAt: timestamp('used_at'),
    revokedAt: timestamp('revoked_at'),
    failedAttempts: integer('failed_attempts').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_activation_credentials_qr_code_id').on(table.qrCodeId)]
);

export const destinationChangeLogs = pgTable(
  'destination_change_logs',
  {
    id: serial('id').primaryKey(),
    qrCodeId: integer('qr_code_id')
      .references(() => qrCodes.id, { onDelete: 'cascade' })
      .notNull(),
    changedByUid: text('changed_by_uid').notNull(),
    oldDestinationUrl: text('old_destination_url'),
    newDestinationUrl: text('new_destination_url').notNull(),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_dest_change_logs_qr_code_id').on(table.qrCodeId)]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUid: text('actor_uid').notNull(),
    actorEmail: text('actor_email'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_audit_logs_created_at').on(table.createdAt)]
);

export const qrScanEvents = pgTable(
  'qr_scan_events',
  {
    id: serial('id').primaryKey(),
    qrCodeId: integer('qr_code_id')
      .references(() => qrCodes.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(),
    deviceType: text('device_type').notNull(),
    scannedAt: timestamp('scanned_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_scan_events_qr_code_id').on(table.qrCodeId),
    index('idx_scan_events_scanned_at').on(table.scannedAt),
  ]
);

export const destinationChangeRequests = pgTable(
  'destination_change_requests',
  {
    id: serial('id').primaryKey(),
    qrCodeId: integer('qr_code_id')
      .references(() => qrCodes.id, { onDelete: 'cascade' })
      .notNull(),
    requesterUid: text('requester_uid').notNull(),
    requesterEmail: text('requester_email').notNull(),
    requestedUrl: text('requested_url').notNull(),
    requestedPlatform: text('requested_platform'),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
    adminNote: text('admin_note'),
    reviewedByUid: text('reviewed_by_uid'),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_change_requests_qr_code_id').on(table.qrCodeId),
    index('idx_change_requests_status').on(table.status),
  ]
);

export const categoryCatalog = pgTable('category_catalog', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // 'cafe' | 'restaurant' | 'hotel' | 'salon' | 'retail' | 'other'
  name: text('name').notNull(),
  description: text('description').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categoryTags = pgTable(
  'category_tags',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => categoryCatalog.id, { onDelete: 'cascade' })
      .notNull(),
    tagKey: text('tag_key').notNull(),
    label: text('label').notNull(),
    sentiment: text('sentiment').notNull(), // 'positive' | 'neutral' | 'negative'
    isCore: boolean('is_core').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_category_tags_category_id').on(table.categoryId),
    uniqueIndex('uq_category_tags_cat_key_ver').on(table.categoryId, table.tagKey, table.version),
  ]
);

export const promptTemplates = pgTable(
  'prompt_templates',
  {
    id: serial('id').primaryKey(),
    categorySlug: text('category_slug').notNull(),
    templateKey: text('template_key').notNull(), // e.g. 'cafe_review_v1'
    version: integer('version').notNull().default(1),
    systemPrompt: text('system_prompt').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdByUid: text('created_by_uid'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_prompt_templates_category_slug').on(table.categorySlug),
    uniqueIndex('uq_prompt_templates_key_ver').on(table.templateKey, table.version),
  ]
);

export const reviewGenerationJobs = pgTable(
  'review_generation_jobs',
  {
    id: serial('id').primaryKey(),
    jobUuid: text('job_uuid').notNull().unique(),
    businessId: integer('business_id').references(() => businesses.id, { onDelete: 'set null' }),
    qrCodeId: integer('qr_code_id')
      .references(() => qrCodes.id, { onDelete: 'cascade' })
      .notNull(),
    sessionId: text('session_id').notNull(),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    rating: integer('rating').notNull(),
    experienceTagIds: jsonb('experience_tag_ids').$type<number[]>().notNull().default([]),
    otherDetail: text('other_detail'),
    comments: text('comments'),
    language: text('language').notNull().default('en'),
    status: text('status').notNull().default('queued'), // 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired'
    promptTemplateKey: text('prompt_template_key').notNull(),
    promptTemplateVersion: integer('prompt_template_version').notNull().default(1),
    assistantStatus: text('assistant_status'), // 'ready' | 'needs_more_detail'
    reviewDraft: text('review_draft'),
    followUpQuestion: text('follow_up_question'),
    errorCode: text('error_code'),
    attemptCount: integer('attempt_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
  },
  (table) => [
    index('idx_review_jobs_business_id').on(table.businessId),
    index('idx_review_jobs_session_id').on(table.sessionId),
    index('idx_review_jobs_status').on(table.status),
  ]
);

export const businessUsage = pgTable(
  'business_usage',
  {
    id: serial('id').primaryKey(),
    businessId: integer('business_id')
      .references(() => businesses.id, { onDelete: 'cascade' })
      .notNull(),
    periodKey: text('period_key').notNull(), // 'YYYY-MM'
    generationCount: integer('generation_count').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('uq_business_usage_biz_period').on(table.businessId, table.periodKey)]
);

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: serial('id').primaryKey(),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    status: text('status').notNull().default('pending'), // 'pending' | 'dispatched' | 'completed' | 'failed'
    attempts: integer('attempts').notNull().default(0),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    dispatchedAt: timestamp('dispatched_at'),
  },
  (table) => [index('idx_outbox_events_status').on(table.status)]
);

export const businessesRelations = relations(businesses, ({ many }) => ({
  links: many(businessLinks),
  linkClicks: many(businessLinkClicks),
  qrCodes: many(qrCodes),
  reviewJobs: many(reviewGenerationJobs),
  usagePeriods: many(businessUsage),
}));

export const businessLinksRelations = relations(businessLinks, ({ one, many }) => ({
  business: one(businesses, {
    fields: [businessLinks.businessId],
    references: [businesses.id],
  }),
  clicks: many(businessLinkClicks),
}));

export const businessLinkClicksRelations = relations(businessLinkClicks, ({ one }) => ({
  business: one(businesses, {
    fields: [businessLinkClicks.businessId],
    references: [businesses.id],
  }),
  link: one(businessLinks, {
    fields: [businessLinkClicks.businessLinkId],
    references: [businessLinks.id],
  }),
  qrCode: one(qrCodes, {
    fields: [businessLinkClicks.qrCodeId],
    references: [qrCodes.id],
  }),
}));

export const qrBatchesRelations = relations(qrBatches, ({ many }) => ({
  qrCodes: many(qrCodes),
}));

export const qrTemplatesRelations = relations(qrTemplates, ({ many }) => ({
  qrCodes: many(qrCodes),
}));

export const qrCodesRelations = relations(qrCodes, ({ one, many }) => ({
  batch: one(qrBatches, {
    fields: [qrCodes.batchId],
    references: [qrBatches.id],
  }),
  template: one(qrTemplates, {
    fields: [qrCodes.templateId],
    references: [qrTemplates.id],
  }),
  business: one(businesses, {
    fields: [qrCodes.businessId],
    references: [businesses.id],
  }),
  activationCredentials: many(activationCredentials),
  destinationChanges: many(destinationChangeLogs),
  changeRequests: many(destinationChangeRequests),
  scanEvents: many(qrScanEvents),
  reviewJobs: many(reviewGenerationJobs),
}));

export const categoryCatalogRelations = relations(categoryCatalog, ({ many }) => ({
  tags: many(categoryTags),
}));

export const categoryTagsRelations = relations(categoryTags, ({ one }) => ({
  category: one(categoryCatalog, {
    fields: [categoryTags.categoryId],
    references: [categoryCatalog.id],
  }),
}));
