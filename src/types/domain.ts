import type {
  BusinessCategorySlug,
  HubLinkType,
  QrCategory,
  QrStatus,
  ReviewLanguage,
  SmartHubThemePreset,
  SocialPlatform,
  TagSentiment,
  UserRole,
} from '../lib/validation/qr.ts';

export interface UserProfileDto {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateThemeConfigDto {
  backgroundHex: string;
  accentHex: string;
  textHex: string;
  mutedTextHex: string;
  borderHex: string;
  layoutVariant: 'sticker' | 'tent' | 'counter' | 'poster' | 'card';
}

export interface QrTemplateDto {
  id: number;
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
  themeConfig: TemplateThemeConfigDto;
  version: number;
  isPublished: boolean;
  hasBleedMarks: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QrCodeDto {
  id: number;
  publicCode: string;
  category: QrCategory;
  platform: SocialPlatform | null;
  ownerUid: string | null;
  businessId?: number | null;
  hubMode?: boolean;
  createdByUid: string;
  batchId: number | null;
  templateId: number | null;
  status: QrStatus;
  destinationUrl: string | null;
  destinationLabel: string | null;
  businessName: string | null;
  configuredByUid: string | null;
  configuredAt: string | null;
  scanCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DestinationChangeLogDto {
  id: number;
  qrCodeId: number;
  changedByUid: string;
  oldDestinationUrl: string | null;
  newDestinationUrl: string;
  reason: string;
  createdAt: string;
}

export interface ActivationCredentialHintDto {
  id: number;
  hint: string;
  expiresAt: string | null;
  usedAt: string | null;
  revokedAt: string | null;
  failedAttempts: number;
  createdAt: string;
}

export interface QrDetailResponse {
  qrCode: QrCodeDto;
  template: QrTemplateDto | null;
  changeLogs: DestinationChangeLogDto[];
  activationCredentials: ActivationCredentialHintDto[];
  permanentUrl: string;
}

export interface QrBatchDto {
  id: number;
  batchCode: string;
  name: string;
  category: QrCategory;
  orderReference: string | null;
  quantityRequested: number;
  quantityCreated: number;
  createdByUid: string;
  createdAt: string;
}

export interface AuditLogDto {
  id: number;
  actorUid: string;
  actorEmail: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ChangeRequestDto {
  id: number;
  qrCodeId: number;
  requesterUid: string;
  requesterEmail: string;
  requestedUrl: string;
  requestedPlatform: SocialPlatform | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNote: string | null;
  reviewedByUid: string | null;
  reviewedAt: string | null;
  createdAt: string;
  publicCode?: string;
  category?: QrCategory;
  currentDestinationUrl?: string | null;
  businessName?: string | null;
}

export interface AnalyticsSummaryDto {
  days: number;
  totalCodes: number;
  totalScansAllTime: number;
  totalScansInWindow: number;
  dailySeries: Array<{ date: string; scans: number }>;
  byCategory: Array<{ category: QrCategory; codes: number; scans: number }>;
  byDevice: Array<{ deviceType: string; scans: number }>;
  topCodes: Array<{
    id: number;
    publicCode: string;
    category: QrCategory;
    businessName: string | null;
    destinationLabel: string | null;
    scanCount: number;
  }>;
}

export interface BusinessLinkDto {
  id: number;
  businessId: number;
  linkType: HubLinkType;
  label: string;
  description: string | null;
  destinationUrl: string;
  displayOrder: number;
  isEnabled: boolean;
  clickCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface BusinessUsageDto {
  periodKey: string;
  used: number;
  limit: number;
  remaining: number;
}

export interface BusinessDto {
  id: number;
  ownerUid: string;
  name: string;
  categorySlug: BusinessCategorySlug;
  branchName: string | null;
  publicAddress: string | null;
  openingHours: string | null;
  contactPhone: string | null;
  description: string | null;
  logoUrl: string | null;
  themePreset: SmartHubThemePreset;
  isPublished: boolean;
  preferredLanguages: ReviewLanguage[];
  aiAssistantEnabled: boolean;
  monthlyAiQuota: number;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessHubAnalyticsDto {
  days: number;
  totalVisitsAllTime: number;
  totalVisitsInWindow: number;
  totalClicksAllTime: number;
  totalClicksInWindow: number;
  clicksByLinkType: Array<{ linkType: HubLinkType; clicks: number }>;
  clicksByLink: Array<{
    linkId: number;
    label: string;
    linkType: HubLinkType;
    isEnabled: boolean;
    totalClicks: number;
    windowClicks: number;
  }>;
  visitsByQr: Array<{
    qrId: number;
    publicCode: string;
    status: QrStatus;
    totalVisits: number;
    windowClicks: number;
  }>;
  dailySeries: Array<{ date: string; visits: number; clicks: number }>;
}

export interface CategoryTagDto {
  id: number;
  categoryId: number;
  tagKey: string;
  label: string;
  sentiment: TagSentiment;
  isCore: boolean;
  isActive: boolean;
  version: number;
  createdAt: string;
}

export interface CategoryCatalogDto {
  id: number;
  slug: BusinessCategorySlug;
  name: string;
  description: string;
  isActive: boolean;
  tags: CategoryTagDto[];
}

export interface PublicSmartHubDto {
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

export interface ReviewGenerationJobDto {
  jobUuid: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired';
  assistantStatus: 'ready' | 'needs_more_detail' | null;
  reviewDraft: string | null;
  followUpQuestion: string | null;
  errorCode: string | null;
  promptTemplateKey: string;
  promptTemplateVersion: number;
  createdAt?: string;
  completedAt?: string | null;
}

export interface PromptTemplateDto {
  id: number;
  categorySlug: BusinessCategorySlug;
  templateKey: string;
  version: number;
  systemPrompt: string;
  isActive: boolean;
  createdByUid: string | null;
  createdAt: string;
}

export interface OutboxEventDto {
  id: number;
  eventType: string;
  payload: Record<string, unknown>;
  status: string;
  attempts: number;
  lastError: string | null;
  createdAt: string;
  dispatchedAt: string | null;
}

