import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aiAssistantOutputSchema,
  BUSINESS_CATEGORIES,
  CATEGORY_PROMPT_KEY_MAP,
  getPromptKeyForCategory,
  validateHubLinkUrl,
} from '../src/lib/validation/qr.ts';
import {
  acquireReviewSessionLock,
  checkAndStartSessionCooldown,
  releaseReviewSessionLock,
} from '../src/server/security/rate-limit.ts';
import { buildReviewAssistantPrompt } from '../src/server/services/review-ai.ts';

const hubTestState = {
  qrs: new Map<
    string,
    {
      id: number;
      publicCode: string;
      category: string;
      platform: string | null;
      ownerUid: string | null;
      status: string;
      destinationUrl: string | null;
      businessName: string | null;
      destinationLabel: string | null;
      hubMode: boolean;
      businessId: number | null;
    }
  >(),
  jobs: new Map<string, any>(),
};

vi.mock('../src/server/middleware/auth.ts', () => ({
  optionalAuth: (_req: any, _res: any, next: any) => next(),
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers.authorization === 'Bearer customer-token') {
      req.profile = {
        id: 2,
        uid: 'customer-1',
        email: 'customer@example.com',
        displayName: 'Cafe Owner',
        role: 'customer',
      };
      next();
      return;
    }
    if (req.headers.authorization === 'Bearer admin-token') {
      req.profile = {
        id: 1,
        uid: 'admin-1',
        email: 'admin@example.com',
        displayName: 'Super Admin',
        role: 'admin',
      };
      next();
      return;
    }
    res.status(401).json({ error: 'Authentication required.' });
  },
  requireAdmin: (req: any, res: any, next: any) => {
    if (req.headers.authorization === 'Bearer admin-token') {
      req.profile = {
        id: 1,
        uid: 'admin-1',
        email: 'admin@example.com',
        displayName: 'Super Admin',
        role: 'admin',
      };
      next();
      return;
    }
    if (req.headers.authorization === 'Bearer customer-token') {
      res.status(403).json({ error: 'Administrator privileges required.' });
      return;
    }
    res.status(401).json({ error: 'Authentication required.' });
  },
}));

vi.mock('../src/server/services/qr-codes.ts', async () => {
  const actual = await vi.importActual<typeof import('../src/server/services/qr-codes.ts')>(
    '../src/server/services/qr-codes.ts'
  );
  return {
    ...actual,
    getPublicQrByCode: async (code: string) => {
      const qr = hubTestState.qrs.get(code.toUpperCase());
      if (!qr) return { found: false, publicCode: code.toUpperCase() };
      return {
        found: true,
        publicCode: qr.publicCode,
        category: qr.category as any,
        platform: qr.platform as any,
        status: qr.status as any,
        destinationUrl: qr.status === 'active' ? qr.destinationUrl : null,
        businessName: qr.businessName,
        destinationLabel: qr.destinationLabel,
        hubMode: qr.hubMode,
      };
    },
    listQrCodes: async () => [],
  };
});

vi.mock('../src/server/services/smart-hub.ts', async () => {
  const { DomainError } = await import('../src/server/services/qr-codes.ts');
  return {
    ensureCatalogSeeded: async () => undefined,
    getCurrentPeriodKey: () => '2026-12',
    listCategoriesWithTags: async () => [
      {
        id: 1,
        slug: 'cafe',
        name: 'Cafe',
        description: 'Coffee shops and bakeries.',
        isActive: true,
        tags: [
          { id: 101, categoryId: 1, tagKey: 'great_coffee', label: 'Great coffee', sentiment: 'positive', isCore: true, isActive: true, version: 1 },
        ],
      },
    ],
    getBusinessForOwner: async (uid: string) => ({
      business: {
        id: 10,
        ownerUid: uid,
        name: 'Roast & Co Cafe',
        categorySlug: 'cafe',
        branchName: 'Downtown',
        description: 'Specialty coffee bar',
        logoUrl: null,
        preferredLanguages: ['en', 'hi', 'hinglish'],
        aiAssistantEnabled: true,
        monthlyAiQuota: 250,
      },
      links: [
        {
          id: 1,
          businessId: 10,
          linkType: 'google_review',
          label: 'Review Us on Google',
          destinationUrl: 'https://g.page/r/roastco/review',
          displayOrder: 0,
          isEnabled: true,
        },
      ],
      usage: { periodKey: '2026-12', used: 4, limit: 250, remaining: 246 },
      qrCodes: [],
    }),
    upsertBusinessForOwner: async (actor: any, input: any) => ({
      id: 10,
      ownerUid: actor.uid,
      ...input,
    }),
    listAllBusinessesAdmin: async () => [
      {
        id: 10,
        ownerUid: 'customer-1',
        name: 'Roast & Co Cafe',
        categorySlug: 'cafe',
        aiAssistantEnabled: true,
        monthlyAiQuota: 250,
        links: [],
        qrCodes: [],
        usage: { periodKey: '2026-12', used: 4, limit: 250, remaining: 246 },
      },
    ],
    adminCreateOrUpdateBusiness: async (admin: any, _id: any, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id: 11, ...input };
    },
    replaceBusinessLinksAdmin: async (admin: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return [];
    },
    linkQrCodesToBusinessAdmin: async (admin: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return [];
    },
    getBusinessAdminDetail: async (admin: any, businessId: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { business: { id: businessId }, links: [], qrCodes: [], usage: { periodKey: '2026-12', used: 0, limit: 250, remaining: 250 } };
    },
    getBusinessAdminPreview: async (admin: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { found: true, publicCode: 'PREVIEW01', status: 'active', hubMode: true, isPreview: true, business: null, links: [], googleReviewUrl: null, tags: [] };
    },
    getBusinessHubAnalytics: async () => ({
      days: 14,
      totalVisitsAllTime: 0,
      totalVisitsInWindow: 0,
      totalClicksAllTime: 0,
      totalClicksInWindow: 0,
      clicksByLinkType: [],
      clicksByLink: [],
      visitsByQr: [],
      dailySeries: [],
    }),
    createBusinessLinkAdmin: async (admin: any, businessId: number, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id: 99, businessId, clickCount: 0, ...input };
    },
    updateBusinessLinkAdmin: async (admin: any, businessId: number, linkId: number, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id: linkId, businessId, clickCount: 0, ...input };
    },
    deleteBusinessLinkAdmin: async (admin: any, _businessId: number, linkId: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { deleted: true, id: linkId };
    },
    reorderBusinessLinksAdmin: async (admin: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return [];
    },
    generateQrForBusinessAdmin: async (admin: any, businessId: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id: 77, publicCode: 'GENHUB01', businessId, hubMode: true, status: 'active' };
    },
    recordPublicHubLinkClick: async () => ({ recorded: true }),
    upsertCategoryAdmin: async (admin: any, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id: 1, ...input };
    },
    createCategoryTagAdmin: async (admin: any, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id: 200, ...input, version: 1 };
    },
    updateCategoryTagAdmin: async (admin: any, id: number, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id, ...input };
    },
    getPublicSmartHubByCode: async (code: string) => {
      const qr = hubTestState.qrs.get(code.toUpperCase());
      if (!qr) {
        return {
          found: false,
          publicCode: code.toUpperCase(),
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
          status: qr.status,
          qrCategory: qr.category,
          hubMode: qr.hubMode,
          business: null,
          links: [],
          googleReviewUrl: null,
          tags: [],
        };
      }
      return {
        found: true,
        publicCode: qr.publicCode,
        status: 'active',
        qrCategory: qr.category,
        hubMode: qr.hubMode,
        business: {
          id: 10,
          name: qr.businessName ?? 'Roast & Co Cafe',
          categorySlug: 'cafe',
          categoryName: 'Cafe',
          branchName: 'Downtown',
          description: 'Specialty coffee',
          logoUrl: null,
          preferredLanguages: ['en', 'hi', 'hinglish'],
          aiAssistantEnabled: true,
        },
        links: [
          {
            id: 1,
            linkType: 'google_review',
            label: 'Leave a Google Review',
            destinationUrl: 'https://g.page/r/roastco/review',
            displayOrder: 0,
          },
          {
            id: 2,
            linkType: 'whatsapp',
            label: 'Chat on WhatsApp',
            destinationUrl: 'https://wa.me/15551234567',
            displayOrder: 1,
          },
        ],
        googleReviewUrl: 'https://g.page/r/roastco/review',
        tags: [
          { id: 101, tagKey: 'great_coffee', label: 'Great coffee', sentiment: 'positive' },
        ],
      };
    },
  };
});

vi.mock('../src/server/services/review-ai.ts', async () => {
  const actual = await vi.importActual<typeof import('../src/server/services/review-ai.ts')>(
    '../src/server/services/review-ai.ts'
  );
  const { DomainError } = await import('../src/server/services/qr-codes.ts');
  return {
    ...actual,
    createAndDispatchReviewJob: async (params: any) => {
      const qr = hubTestState.qrs.get(params.publicCode.toUpperCase());
      if (!qr) throw new DomainError('QR code not found.', 404);
      if (qr.status !== 'active') throw new DomainError('This QR code is not currently active.', 410);
      // Enforce category tag mismatch rejection
      if (params.tagIds.some((id: number) => id !== 101)) {
        throw new DomainError(
          'One or more selected experience tags do not belong to this business category.',
          400
        );
      }
      const job = {
        jobUuid: '11111111-2222-3333-4444-555555555555',
        status: 'queued',
        assistantStatus: null,
        reviewDraft: null,
        followUpQuestion: null,
        errorCode: null,
        promptTemplateKey: 'cafe_review_v1',
        promptTemplateVersion: 1,
      };
      hubTestState.jobs.set(job.jobUuid, job);
      return job;
    },
    getReviewJobStatus: async (jobUuid: string) => {
      const job = hubTestState.jobs.get(jobUuid);
      if (!job) throw new DomainError('Review generation job not found.', 404);
      return job;
    },
    completeReviewJobFromCallback: async (authHeader: string | undefined, payload: any) => {
      const secret = process.env.N8N_REVIEW_WEBHOOK_SECRET || 'test-n8n-secret';
      if (authHeader !== `Bearer ${secret}`) {
        throw new DomainError('Unauthorized callback signature.', 401);
      }
      const existing = hubTestState.jobs.get(payload.jobUuid);
      if (!existing) throw new DomainError('Job not found.', 404);
      const updated = {
        ...existing,
        status: payload.status,
        assistantStatus: payload.result?.status ?? null,
        reviewDraft: payload.result?.reviewDraft ?? null,
        followUpQuestion: payload.result?.followUpQuestion ?? null,
        errorCode: payload.errorCode ?? null,
      };
      hubTestState.jobs.set(payload.jobUuid, updated);
      return updated;
    },
    listPromptTemplatesAdmin: async () => [],
    createPromptTemplateVersionAdmin: async (admin: any, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id: 1, ...input, version: 2 };
    },
    activatePromptTemplateVersionAdmin: async (admin: any, id: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return { id, isActive: true };
    },
    testPromptTemplateAdmin: async (admin: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return {
        templateKey: 'cafe_review_v1',
        version: 1,
        output: { status: 'ready', reviewDraft: 'Sample review', followUpQuestion: '' },
      };
    },
    getAdminAiOperationsOverview: async (admin: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      return {
        counts: { total: 0, completed: 0, processing: 0, failed: 0 },
        jobs: [],
        outbox: [],
        webhookConfigured: false,
        geminiConfigured: true,
      };
    },
  };
});

import { createApiRouter } from '../src/server/app.ts';

describe('Smart Hub, Category Tags, and Star-Rating AI Review Assistant', () => {
  let server: http.Server;
  let baseUrl: string;
  const originalN8nSecret = process.env.N8N_REVIEW_WEBHOOK_SECRET;

  beforeAll(async () => {
    process.env.N8N_REVIEW_WEBHOOK_SECRET = 'test-n8n-secret';
    const app = express();
    app.use(express.json());
    app.use(createApiRouter());
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    process.env.N8N_REVIEW_WEBHOOK_SECRET = originalN8nSecret;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    hubTestState.qrs.clear();
    hubTestState.jobs.clear();

    hubTestState.qrs.set('HUB00001', {
      id: 1,
      publicCode: 'HUB00001',
      category: 'google_review',
      platform: null,
      ownerUid: 'customer-1',
      status: 'active',
      destinationUrl: 'https://g.page/r/roastco/review',
      businessName: 'Roast & Co Cafe',
      destinationLabel: 'Smart Hub',
      hubMode: true,
      businessId: 10,
    });
    hubTestState.qrs.set('DIR00001', {
      id: 2,
      publicCode: 'DIR00001',
      category: 'custom_url',
      platform: null,
      ownerUid: 'customer-1',
      status: 'active',
      destinationUrl: 'https://roastco.example/menu',
      businessName: 'Roast & Co Cafe',
      destinationLabel: 'Menu',
      hubMode: false,
      businessId: null,
    });
    hubTestState.qrs.set('REVOKED1', {
      id: 3,
      publicCode: 'REVOKED1',
      category: 'google_review',
      platform: null,
      ownerUid: 'customer-1',
      status: 'revoked',
      destinationUrl: 'https://g.page/r/roastco/review',
      businessName: 'Revoked Cafe',
      destinationLabel: null,
      hubMode: true,
      businessId: 10,
    });
    hubTestState.qrs.set('EXPIRED1', {
      id: 4,
      publicCode: 'EXPIRED1',
      category: 'google_review',
      platform: null,
      ownerUid: 'customer-1',
      status: 'expired',
      destinationUrl: 'https://g.page/r/roastco/review',
      businessName: 'Expired Cafe',
      destinationLabel: null,
      hubMode: true,
      businessId: 10,
    });
    hubTestState.qrs.set('UNCLAIM1', {
      id: 5,
      publicCode: 'UNCLAIM1',
      category: 'google_review',
      platform: null,
      ownerUid: null,
      status: 'unclaimed',
      destinationUrl: null,
      businessName: null,
      destinationLabel: null,
      hubMode: false,
      businessId: null,
    });
  });

  it('validates Smart Hub links (WhatsApp normalization, Google Review domain check, HTTPS & SSRF blocking)', () => {
    const waPhone = validateHubLinkUrl('whatsapp', '+1 555-234-5678');
    expect(waPhone.valid).toBe(true);
    expect(waPhone.normalizedUrl).toBe('https://wa.me/15552345678');

    expect(validateHubLinkUrl('whatsapp', '123').valid).toBe(false);
    expect(validateHubLinkUrl('google_review', 'https://g.page/r/abc123/review').valid).toBe(true);
    expect(validateHubLinkUrl('google_review', 'https://not-google.example/review').valid).toBe(false);
    expect(validateHubLinkUrl('website', 'http://insecure.example').valid).toBe(false);
    expect(validateHubLinkUrl('website', 'https://127.0.0.1/secret').valid).toBe(false);
    expect(validateHubLinkUrl('instagram', 'https://instagram.com/roastco').valid).toBe(true);
    expect(validateHubLinkUrl('instagram', 'https://facebook.com/roastco').valid).toBe(false);
  });

  it('enforces exact category-to-prompt-key mapping without silent cafe fallback', () => {
    for (const slug of BUSINESS_CATEGORIES) {
      expect(getPromptKeyForCategory(slug)).toBe(CATEGORY_PROMPT_KEY_MAP[slug]);
    }
    expect(getPromptKeyForCategory('unknown_vertical')).toBeNull();
    expect(getPromptKeyForCategory('restaurant')).toBe('restaurant_review_v1');
    expect(getPromptKeyForCategory('hotel')).toBe('hotel_review_v1');
    expect(getPromptKeyForCategory('salon')).toBe('salon_review_v1');
    expect(getPromptKeyForCategory('retail')).toBe('retail_review_v1');
    expect(getPromptKeyForCategory('other')).toBe('general_business_review_v1');
  });

  it('strictly validates AI assistant structured JSON output contract', () => {
    expect(
      aiAssistantOutputSchema.safeParse({
        status: 'ready',
        reviewDraft: 'Stopped by Roast & Co Cafe for espresso and pastries—loved the cozy ambiance!',
        followUpQuestion: '',
      }).success
    ).toBe(true);

    expect(
      aiAssistantOutputSchema.safeParse({
        status: 'needs_more_detail',
        reviewDraft: '',
        followUpQuestion: 'What stood out most during your visit?',
      }).success
    ).toBe(true);

    // Rejects empty draft on ready
    expect(
      aiAssistantOutputSchema.safeParse({
        status: 'ready',
        reviewDraft: '',
        followUpQuestion: '',
      }).success
    ).toBe(false);

    // Rejects empty followUpQuestion on needs_more_detail
    expect(
      aiAssistantOutputSchema.safeParse({
        status: 'needs_more_detail',
        reviewDraft: '',
        followUpQuestion: '',
      }).success
    ).toBe(false);

    // Rejects unknown extra fields (.strict())
    expect(
      aiAssistantOutputSchema.safeParse({
        status: 'ready',
        reviewDraft: 'Great coffee and friendly baristas.',
        followUpQuestion: '',
        extraField: 'unexpected',
      }).success
    ).toBe(false);
  });

  it('builds grounded AI review prompts with server-verified category and selected language', () => {
    const prompt = buildReviewAssistantPrompt({
      businessName: 'Urban Salon',
      categorySlug: 'salon',
      rating: 5,
      selectedTags: [{ label: 'Skilled stylist', sentiment: 'positive' }],
      otherDetail: 'Quiet studio',
      comments: 'Felt listened to during consultation.',
      language: 'hinglish',
    });

    expect(prompt).toContain('Business Name: Urban Salon');
    expect(prompt).toContain('Verified Business Category: Salon (salon)');
    expect(prompt).toContain('Star Rating Selected by Customer: 5 / 5');
    expect(prompt).toContain('Requested Output Language: Hinglish (hinglish)');
    expect(prompt).toContain('Skilled stylist (positive)');
    expect(prompt).toContain('Other Highlight: Quiet studio');
  });

  it('enforces session cooldown and concurrency locks for AI draft requests', () => {
    const sid = 'sess-lock-test-1';
    expect(acquireReviewSessionLock(sid).allowed).toBe(true);
    expect(acquireReviewSessionLock(sid).allowed).toBe(false);
    releaseReviewSessionLock(sid);
    expect(acquireReviewSessionLock(sid).allowed).toBe(true);
    releaseReviewSessionLock(sid);

    const cd1 = checkAndStartSessionCooldown('sess-cd-1', 10_000);
    expect(cd1.allowed).toBe(true);
    const cd2 = checkAndStartSessionCooldown('sess-cd-1', 10_000);
    expect(cd2.allowed).toBe(false);
    expect(cd2.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('serves Smart Hub 200 on /q/:code when hubMode=true, 307 redirect when false, and 410 for revoked/expired QRs', async () => {
    const hubRes = await fetch(`${baseUrl}/q/HUB00001`, { redirect: 'manual' });
    expect(hubRes.status).toBe(200);
    const hubBody = await hubRes.json();
    expect(hubBody.hubMode).toBe(true);

    const dirRes = await fetch(`${baseUrl}/q/DIR00001`, { redirect: 'manual' });
    expect(dirRes.status).toBe(307);
    expect(dirRes.headers.get('location')).toBe('https://roastco.example/menu');

    const revokedRes = await fetch(`${baseUrl}/q/REVOKED1`, { redirect: 'manual' });
    expect(revokedRes.status).toBe(410);

    const expiredRes = await fetch(`${baseUrl}/q/EXPIRED1`, { redirect: 'manual' });
    expect(expiredRes.status).toBe(410);
  });

  it('serves /api/public/business/:code cleanly with active, unclaimed, and revoked/expired states', async () => {
    const okRes = await fetch(`${baseUrl}/api/public/business/HUB00001`);
    expect(okRes.status).toBe(200);
    const okData = await okRes.json();
    expect(okData.business.name).toBe('Roast & Co Cafe');
    expect(okData.links).toHaveLength(2);
    expect(okData.tags).toHaveLength(1);

    const unclaimedRes = await fetch(`${baseUrl}/api/public/business/UNCLAIM1`);
    expect(unclaimedRes.status).toBe(409);

    const revokedRes = await fetch(`${baseUrl}/api/public/business/REVOKED1`);
    expect(revokedRes.status).toBe(410);

    const missingRes = await fetch(`${baseUrl}/api/public/business/MISSING9`);
    expect(missingRes.status).toBe(404);
  });

  it('rejects invalid AI review payloads and cross-category tags, accepts valid job & callback', async () => {
    // Comment > 500 chars rejected
    const longCommentRes = await fetch(`${baseUrl}/api/reviews/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        publicCode: 'HUB00001',
        sessionId: 'session-12345678',
        idempotencyKey: 'idem-key-12345678',
        rating: 5,
        tagIds: [101],
        comments: 'x'.repeat(501),
        language: 'en',
      }),
    });
    expect(longCommentRes.status).toBe(400);

    // Cross-category tag rejected
    const badTagRes = await fetch(`${baseUrl}/api/reviews/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        publicCode: 'HUB00001',
        sessionId: 'session-12345678',
        idempotencyKey: 'idem-key-12345679',
        rating: 5,
        tagIds: [999],
        language: 'en',
      }),
    });
    expect(badTagRes.status).toBe(400);

    // Valid generation request returns 202
    const validRes = await fetch(`${baseUrl}/api/reviews/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        publicCode: 'HUB00001',
        sessionId: 'session-12345678',
        idempotencyKey: 'idem-key-12345680',
        rating: 5,
        tagIds: [101],
        comments: 'Loved the espresso.',
        language: 'en',
      }),
    });
    expect(validRes.status).toBe(202);
    const validData = await validRes.json();
    expect(validData.job.jobUuid).toBe('11111111-2222-3333-4444-555555555555');

    // Unauthorized n8n callback rejected with 401
    const unauthCb = await fetch(`${baseUrl}/api/internal/reviews/complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer wrong-secret',
      },
      body: JSON.stringify({
        jobUuid: '11111111-2222-3333-4444-555555555555',
        status: 'completed',
        result: {
          status: 'ready',
          reviewDraft: 'Loved the espresso and service at Roast & Co Cafe!',
          followUpQuestion: '',
        },
      }),
    });
    expect(unauthCb.status).toBe(401);

    // Valid n8n callback completes job
    const okCb = await fetch(`${baseUrl}/api/internal/reviews/complete`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-n8n-secret',
      },
      body: JSON.stringify({
        jobUuid: '11111111-2222-3333-4444-555555555555',
        status: 'completed',
        result: {
          status: 'ready',
          reviewDraft: 'Loved the espresso and service at Roast & Co Cafe!',
          followUpQuestion: '',
        },
      }),
    });
    expect(okCb.status).toBe(200);
    const cbData = await okCb.json();
    expect(cbData.job.status).toBe('completed');
    expect(cbData.job.reviewDraft).toContain('Roast & Co Cafe');
  });

  it('enforces Business Owner vs. Super Admin RBAC boundaries', async () => {
    const ownerProfile = await fetch(`${baseUrl}/api/business/profile`, {
      headers: { Authorization: 'Bearer customer-token' },
    });
    expect(ownerProfile.status).toBe(200);
    const profileBody = await ownerProfile.json();
    expect(profileBody.business.name).toBe('Roast & Co Cafe');

    for (const adminPath of [
      '/api/admin/businesses',
      '/api/admin/categories',
      '/api/admin/prompts',
      '/api/admin/operations/jobs',
    ]) {
      const custRes = await fetch(`${baseUrl}${adminPath}`, {
        headers: { Authorization: 'Bearer customer-token' },
      });
      expect(custRes.status).toBe(403);

      const adminRes = await fetch(`${baseUrl}${adminPath}`, {
        headers: { Authorization: 'Bearer admin-token' },
      });
      expect(adminRes.status).toBe(200);
    }
  });
});
