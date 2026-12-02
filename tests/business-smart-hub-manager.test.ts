import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HUB_LINK_TYPES,
  validateBusinessLogoInput,
  validateHubLinkUrl,
  type HubLinkType,
} from '../src/lib/validation/qr.ts';

interface MemBusiness {
  id: number;
  ownerUid: string;
  name: string;
  categorySlug: string;
  branchName: string | null;
  publicAddress: string | null;
  openingHours: string | null;
  contactPhone: string | null;
  description: string | null;
  logoUrl: string | null;
  themePreset: string;
  isPublished: boolean;
  preferredLanguages: string[];
  aiAssistantEnabled: boolean;
  monthlyAiQuota: number;
}

interface MemLink {
  id: number;
  businessId: number;
  linkType: HubLinkType;
  label: string;
  description: string | null;
  destinationUrl: string;
  displayOrder: number;
  isEnabled: boolean;
  clickCount: number;
}

interface MemQr {
  id: number;
  publicCode: string;
  businessId: number | null;
  ownerUid: string | null;
  status: string;
  hubMode: boolean;
  category: string;
  scanCount: number;
  businessName: string | null;
  destinationLabel: string | null;
  destinationUrl: string | null;
}

const memDb = {
  nextBizId: 1,
  nextLinkId: 1,
  nextQrId: 1,
  businesses: new Map<number, MemBusiness>(),
  links: new Map<number, MemLink>(),
  qrs: new Map<string, MemQr>(),
};

vi.mock('../src/server/middleware/auth.ts', () => ({
  optionalAuth: (_req: any, _res: any, next: any) => next(),
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers.authorization === 'Bearer customer-token') {
      req.profile = {
        id: 2,
        uid: 'customer-1',
        email: 'owner@chaihouse.in',
        displayName: 'Chai Owner',
        role: 'customer',
      };
      next();
      return;
    }
    if (req.headers.authorization === 'Bearer admin-token') {
      req.profile = {
        id: 1,
        uid: 'admin-1',
        email: 'admin@folioqr.in',
        displayName: 'Platform Admin',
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
        email: 'admin@folioqr.in',
        displayName: 'Platform Admin',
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
      const qr = memDb.qrs.get(code.toUpperCase());
      if (!qr) return { found: false, publicCode: code.toUpperCase() };
      return {
        found: true,
        publicCode: qr.publicCode,
        category: qr.category as any,
        platform: null,
        status: qr.status as any,
        destinationUrl: qr.status === 'active' ? qr.destinationUrl : null,
        businessName: qr.businessName,
        destinationLabel: qr.destinationLabel,
        hubMode: qr.hubMode,
      };
    },
  };
});

vi.mock('../src/server/services/smart-hub.ts', async () => {
  const { DomainError } = await import('../src/server/services/qr-codes.ts');
  const { validateHubLinkUrl: checkUrl, validateBusinessLogoInput: checkLogo } = await import(
    '../src/lib/validation/qr.ts'
  );

  return {
    ensureCatalogSeeded: async () => undefined,
    getCurrentPeriodKey: () => '2026-12',
    listCategoriesWithTags: async () => [],
    getBusinessForOwner: async () => null,
    upsertBusinessForOwner: async () => {
      throw new DomainError('Not mocked', 500);
    },
    listAllBusinessesAdmin: async () => Array.from(memDb.businesses.values()),
    adminCreateOrUpdateBusiness: async (admin: any, businessId: number | null, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      const logoRes = checkLogo(input.logoUrl);
      if (!logoRes.valid) throw new DomainError(logoRes.error ?? 'Invalid logo', 400);

      if (businessId !== null) {
        const existing = memDb.businesses.get(businessId);
        if (!existing) throw new DomainError('Business not found.', 404);
        const updated: MemBusiness = {
          ...existing,
          ...input,
          logoUrl: input.logoUrl !== undefined ? logoRes.normalizedUrl : existing.logoUrl,
        };
        memDb.businesses.set(businessId, updated);
        return updated;
      }

      const id = memDb.nextBizId++;
      const created: MemBusiness = {
        id,
        ownerUid: input.ownerUid || 'customer-1',
        name: input.name,
        categorySlug: input.categorySlug,
        branchName: input.branchName ?? null,
        publicAddress: input.publicAddress ?? null,
        openingHours: input.openingHours ?? null,
        contactPhone: input.contactPhone ?? null,
        description: input.description ?? null,
        logoUrl: logoRes.normalizedUrl,
        themePreset: input.themePreset ?? 'obsidian_neon',
        isPublished: input.isPublished ?? true,
        preferredLanguages: input.preferredLanguages ?? ['en', 'hi', 'hinglish'],
        aiAssistantEnabled: input.aiAssistantEnabled ?? true,
        monthlyAiQuota: input.monthlyAiQuota ?? 250,
      };
      memDb.businesses.set(id, created);
      return created;
    },
    getBusinessAdminDetail: async (admin: any, businessId: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      const biz = memDb.businesses.get(businessId);
      if (!biz) throw new DomainError('Business not found.', 404);
      const links = Array.from(memDb.links.values())
        .filter((l) => l.businessId === businessId)
        .sort((a, b) => a.displayOrder - b.displayOrder || a.id - b.id);
      const qrCodes = Array.from(memDb.qrs.values()).filter((q) => q.businessId === businessId);
      return {
        business: biz,
        links,
        qrCodes,
        usage: { periodKey: '2026-12', used: 0, limit: biz.monthlyAiQuota, remaining: biz.monthlyAiQuota },
      };
    },
    createBusinessLinkAdmin: async (admin: any, businessId: number, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      if (!memDb.businesses.get(businessId)) throw new DomainError('Business not found.', 404);
      const res = checkUrl(input.linkType, input.destinationUrl);
      if (!res.valid || !res.normalizedUrl) throw new DomainError(res.error ?? 'Invalid URL', 400);
      const id = memDb.nextLinkId++;
      const created: MemLink = {
        id,
        businessId,
        linkType: input.linkType,
        label: input.label.trim(),
        description: input.description?.trim() || null,
        destinationUrl: res.normalizedUrl,
        displayOrder: input.displayOrder ?? id,
        isEnabled: input.isEnabled ?? true,
        clickCount: 0,
      };
      memDb.links.set(id, created);
      return created;
    },
    updateBusinessLinkAdmin: async (admin: any, businessId: number, linkId: number, input: any) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      const existing = memDb.links.get(linkId);
      if (!existing || existing.businessId !== businessId) {
        throw new DomainError('Business link not found.', 404);
      }
      const nextType = (input.linkType ?? existing.linkType) as HubLinkType;
      const res = checkUrl(nextType, input.destinationUrl ?? existing.destinationUrl);
      if (!res.valid || !res.normalizedUrl) throw new DomainError(res.error ?? 'Invalid URL', 400);
      const updated: MemLink = {
        ...existing,
        linkType: nextType,
        label: input.label !== undefined ? input.label.trim() : existing.label,
        description:
          input.description !== undefined ? input.description?.trim() || null : existing.description,
        destinationUrl: res.normalizedUrl,
        displayOrder: input.displayOrder ?? existing.displayOrder,
        isEnabled: input.isEnabled ?? existing.isEnabled,
      };
      memDb.links.set(linkId, updated);
      return updated;
    },
    deleteBusinessLinkAdmin: async (admin: any, businessId: number, linkId: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      const existing = memDb.links.get(linkId);
      if (!existing || existing.businessId !== businessId) {
        throw new DomainError('Business link not found.', 404);
      }
      memDb.links.delete(linkId);
      return { deleted: true, id: linkId };
    },
    reorderBusinessLinksAdmin: async (admin: any, businessId: number, linkIds: number[]) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      const current = Array.from(memDb.links.values()).filter((l) => l.businessId === businessId);
      if (current.length !== linkIds.length) {
        throw new DomainError('Reorder list must include every link belonging to this business.', 400);
      }
      linkIds.forEach((id, idx) => {
        const row = memDb.links.get(id);
        if (!row || row.businessId !== businessId) {
          throw new DomainError('Invalid link ID.', 400);
        }
        memDb.links.set(id, { ...row, displayOrder: idx });
      });
      return Array.from(memDb.links.values())
        .filter((l) => l.businessId === businessId)
        .sort((a, b) => a.displayOrder - b.displayOrder);
    },
    replaceBusinessLinksAdmin: async () => [],
    linkQrCodesToBusinessAdmin: async () => [],
    generateQrForBusinessAdmin: async (admin: any, businessId: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      const biz = memDb.businesses.get(businessId);
      if (!biz) throw new DomainError('Business not found.', 404);
      const id = memDb.nextQrId++;
      const publicCode = `K8F3X9P${id}`;
      const qr: MemQr = {
        id,
        publicCode,
        businessId: biz.id,
        ownerUid: biz.ownerUid,
        status: 'active',
        hubMode: true,
        category: 'google_review',
        scanCount: 3,
        businessName: biz.name,
        destinationLabel: 'Smart Hub',
        destinationUrl: null,
      };
      memDb.qrs.set(publicCode, qr);
      return qr;
    },
    getBusinessAdminPreview: async (admin: any, businessId: number) => {
      if (admin.role !== 'admin') throw new DomainError('Forbidden', 403);
      const biz = memDb.businesses.get(businessId);
      if (!biz) throw new DomainError('Business not found.', 404);
      const links = Array.from(memDb.links.values())
        .filter((l) => l.businessId === businessId)
        .sort((a, b) => a.displayOrder - b.displayOrder);
      return {
        found: true,
        publicCode: 'PREVIEW01',
        status: biz.isPublished ? 'active' : 'unpublished',
        hubMode: true,
        isPreview: true,
        business: {
          name: biz.name,
          categorySlug: biz.categorySlug,
          categoryName: 'Cafe',
          branchName: biz.branchName,
          publicAddress: biz.publicAddress,
          openingHours: biz.openingHours,
          contactPhone: biz.contactPhone,
          description: biz.description,
          logoUrl: biz.logoUrl,
          themePreset: biz.themePreset,
          isPublished: biz.isPublished,
          preferredLanguages: biz.preferredLanguages,
          aiAssistantEnabled: biz.aiAssistantEnabled,
        },
        links,
        googleReviewUrl: links.find((l) => l.linkType === 'google_review' && l.isEnabled)?.destinationUrl ?? null,
        tags: [],
      };
    },
    getPublicSmartHubByCode: async (code: string) => {
      const qr = memDb.qrs.get(code.toUpperCase());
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
          hubMode: qr.hubMode,
          business: null,
          links: [],
          googleReviewUrl: null,
          tags: [],
        };
      }
      const biz = qr.businessId ? memDb.businesses.get(qr.businessId) ?? null : null;
      if (biz && !biz.isPublished) {
        return {
          found: true,
          publicCode: qr.publicCode,
          status: 'unpublished',
          hubMode: qr.hubMode,
          business: null,
          links: [],
          googleReviewUrl: null,
          tags: [],
        };
      }
      const links = biz
        ? Array.from(memDb.links.values())
            .filter((l) => l.businessId === biz.id && l.isEnabled)
            .sort((a, b) => a.displayOrder - b.displayOrder)
        : [];
      return {
        found: true,
        publicCode: qr.publicCode,
        status: 'active',
        hubMode: true,
        business: biz
          ? {
              name: biz.name,
              categorySlug: biz.categorySlug,
              categoryName: 'Cafe',
              branchName: biz.branchName,
              publicAddress: biz.publicAddress,
              openingHours: biz.openingHours,
              contactPhone: biz.contactPhone,
              description: biz.description,
              logoUrl: biz.logoUrl,
              themePreset: biz.themePreset,
              preferredLanguages: biz.preferredLanguages,
              aiAssistantEnabled: biz.aiAssistantEnabled,
            }
          : null,
        links,
        googleReviewUrl: links.find((l) => l.linkType === 'google_review')?.destinationUrl ?? null,
        tags: [],
      };
    },
    recordPublicHubLinkClick: async (params: { code: string; linkId: number; userAgent?: string }) => {
      if (/curl|bot/i.test(params.userAgent ?? '')) {
        return { recorded: false };
      }
      const qr = memDb.qrs.get(params.code.toUpperCase());
      if (!qr || qr.status !== 'active' || !qr.businessId) return { recorded: false };
      const biz = memDb.businesses.get(qr.businessId);
      if (!biz || !biz.isPublished) return { recorded: false };
      const link = memDb.links.get(params.linkId);
      if (!link || link.businessId !== biz.id || !link.isEnabled) return { recorded: false };
      memDb.links.set(link.id, { ...link, clickCount: link.clickCount + 1 });
      return { recorded: true };
    },
    getBusinessHubAnalytics: async (requester: any, businessId: number | null) => {
      const biz =
        businessId !== null
          ? memDb.businesses.get(businessId)
          : Array.from(memDb.businesses.values()).find((b) => b.ownerUid === requester.uid);
      if (!biz) throw new DomainError('Business profile not found.', 404);
      if (requester.role !== 'admin' && biz.ownerUid !== requester.uid) {
        throw new DomainError('Forbidden', 403);
      }
      const links = Array.from(memDb.links.values()).filter((l) => l.businessId === biz.id);
      const qrs = Array.from(memDb.qrs.values()).filter((q) => q.businessId === biz.id);
      return {
        days: 14,
        totalVisitsAllTime: qrs.reduce((s, q) => s + q.scanCount, 0),
        totalVisitsInWindow: qrs.reduce((s, q) => s + q.scanCount, 0),
        totalClicksAllTime: links.reduce((s, l) => s + l.clickCount, 0),
        totalClicksInWindow: links.reduce((s, l) => s + l.clickCount, 0),
        clicksByLinkType: [],
        clicksByLink: links.map((l) => ({
          linkId: l.id,
          label: l.label,
          linkType: l.linkType,
          isEnabled: l.isEnabled,
          totalClicks: l.clickCount,
          windowClicks: l.clickCount,
        })),
        visitsByQr: qrs.map((q) => ({
          qrId: q.id,
          publicCode: q.publicCode,
          status: q.status,
          totalVisits: q.scanCount,
          windowClicks: 0,
        })),
        dailySeries: [],
      };
    },
    upsertCategoryAdmin: async () => undefined,
    createCategoryTagAdmin: async () => undefined,
    updateCategoryTagAdmin: async () => undefined,
  };
});

import { createApiRouter } from '../src/server/app.ts';

describe('Dynamic QR Business Smart Hub Link Manager & Public Resolution', () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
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
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    memDb.nextBizId = 1;
    memDb.nextLinkId = 1;
    memDb.nextQrId = 1;
    memDb.businesses.clear();
    memDb.links.clear();
    memDb.qrs.clear();
  });

  it('validates all 11 Smart Hub link types, tel: links, unsafe protocols, and safe logo inputs', () => {
    expect(HUB_LINK_TYPES).toHaveLength(11);
    expect(validateHubLinkUrl('maps', 'https://maps.app.goo.gl/AbCdEf123').valid).toBe(true);
    expect(validateHubLinkUrl('maps', 'https://evil.example/maps').valid).toBe(false);
    expect(validateHubLinkUrl('youtube', 'https://youtube.com/@chaihouse').valid).toBe(true);
    expect(validateHubLinkUrl('youtube', 'https://vimeo.com/12345').valid).toBe(false);
    expect(validateHubLinkUrl('linkedin', 'https://linkedin.com/company/folioqr').valid).toBe(true);
    expect(validateHubLinkUrl('booking', 'tel:+91 98765-43210').normalizedUrl).toBe('tel:+919876543210');
    expect(validateHubLinkUrl('custom', 'javascript:alert(1)').valid).toBe(false);
    expect(validateHubLinkUrl('custom', 'data:text/html,<script>alert(1)</script>').valid).toBe(false);
    expect(validateHubLinkUrl('menu', 'https://192.168.1.1/menu.pdf').valid).toBe(false);

    expect(validateBusinessLogoInput('https://cdn.example.in/logo.webp').valid).toBe(true);
    expect(validateBusinessLogoInput('data:image/png;base64,AAAA').valid).toBe(true);
    expect(validateBusinessLogoInput('data:image/svg+xml;base64,PHN2Zz4=').valid).toBe(false);
    expect(validateBusinessLogoInput(`data:image/png;base64,${'A'.repeat(400_000)}`).valid).toBe(
      false
    );
  });

  it('supports full admin Smart Hub workflow, live link edits on permanent QR, reordering, deletion safety, click analytics, and publish gating', async () => {
    // 1. Admin creates a business
    const createBizRes = await fetch(`${baseUrl}/api/admin/businesses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({
        name: 'Chai House Bengaluru',
        categorySlug: 'cafe',
        branchName: 'Indiranagar',
        publicAddress: '100 Feet Road, Indiranagar',
        openingHours: '8:00 AM - 10:30 PM',
        contactPhone: '+91 98765 43210',
        themePreset: 'crisp_light',
        isPublished: true,
        ownerUid: 'customer-1',
      }),
    });
    expect(createBizRes.status).toBe(201);
    const { business } = await createBizRes.json();

    // 2. Non-admin customer is blocked from admin link endpoints (403)
    const forbidAdd = await fetch(`${baseUrl}/api/admin/businesses/${business.id}/links`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer customer-token',
      },
      body: JSON.stringify({
        linkType: 'website',
        label: 'Visit Website',
        destinationUrl: 'https://chaihouse.in',
      }),
    });
    expect(forbidAdd.status).toBe(403);

    // 3. Admin adds Google Review, WhatsApp, Instagram, Maps links
    const linksToCreate = [
      { linkType: 'google_review', label: 'Google Review', destinationUrl: 'https://g.page/r/chai1/review' },
      { linkType: 'whatsapp', label: 'Order on WhatsApp', destinationUrl: '919876543210' },
      { linkType: 'instagram', label: 'Follow Instagram', destinationUrl: 'https://instagram.com/chaihouse' },
      { linkType: 'maps', label: 'Get Directions', destinationUrl: 'https://maps.app.goo.gl/ChaiMap' },
    ];
    const createdLinks: MemLink[] = [];
    for (const payload of linksToCreate) {
      const res = await fetch(`${baseUrl}/api/admin/businesses/${business.id}/links`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify(payload),
      });
      expect(res.status).toBe(201);
      const body = await res.json();
      createdLinks.push(body.link);
    }

    // 4. Admin generates permanent Smart Hub QR
    const qrRes = await fetch(`${baseUrl}/api/admin/businesses/${business.id}/generate-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({}),
    });
    expect(qrRes.status).toBe(201);
    const { qrCode, permanentUrl } = await qrRes.json();
    expect(permanentUrl).toContain(`/q/${qrCode.publicCode}`);

    // 5. Public scanner opens permanent Smart Hub
    const pub1 = await fetch(`${baseUrl}/api/public/business/${qrCode.publicCode}`);
    expect(pub1.status).toBe(200);
    const hub1 = await pub1.json();
    expect(hub1.business.name).toBe('Chai House Bengaluru');
    expect(hub1.business.id).toBeUndefined(); // Internal DB ID omitted
    expect(hub1.business.themePreset).toBe('crisp_light');
    expect(hub1.links.map((l: any) => l.label)).toEqual([
      'Google Review',
      'Order on WhatsApp',
      'Follow Instagram',
      'Get Directions',
    ]);

    // 6. Admin reorders buttons, disables Instagram, and updates Google Review URL
    const reorderedIds = [createdLinks[1].id, createdLinks[0].id, createdLinks[3].id, createdLinks[2].id];
    const reorderRes = await fetch(`${baseUrl}/api/admin/businesses/${business.id}/links/reorder`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({ linkIds: reorderedIds }),
    });
    expect(reorderRes.status).toBe(200);

    await fetch(`${baseUrl}/api/admin/businesses/${business.id}/links/${createdLinks[2].id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({ isEnabled: false }),
    });

    await fetch(`${baseUrl}/api/admin/businesses/${business.id}/links/${createdLinks[0].id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({ destinationUrl: 'https://g.page/r/chai-updated/review' }),
    });

    // Public view on the SAME QR reflects updated order, updated URL, and hides disabled Instagram
    const pub2 = await fetch(`${baseUrl}/api/public/business/${qrCode.publicCode}`);
    expect(pub2.status).toBe(200);
    const hub2 = await pub2.json();
    expect(hub2.links.map((l: any) => l.label)).toEqual([
      'Order on WhatsApp',
      'Google Review',
      'Get Directions',
    ]);
    expect(hub2.googleReviewUrl).toBe('https://g.page/r/chai-updated/review');

    // 7. Click tracking (human user vs crawler) & Analytics separation
    const humanClick = await fetch(`${baseUrl}/api/public/business/${qrCode.publicCode}/click`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      },
      body: JSON.stringify({ linkId: createdLinks[1].id }),
    });
    expect(humanClick.status).toBe(200);
    expect((await humanClick.json()).recorded).toBe(true);

    const botClick = await fetch(`${baseUrl}/api/public/business/${qrCode.publicCode}/click`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'curl/8.5.0',
      },
      body: JSON.stringify({ linkId: createdLinks[1].id }),
    });
    expect((await botClick.json()).recorded).toBe(false);

    const ownerAnalyticsRes = await fetch(`${baseUrl}/api/business/analytics`, {
      headers: { Authorization: 'Bearer customer-token' },
    });
    expect(ownerAnalyticsRes.status).toBe(200);
    const analyticsBody = await ownerAnalyticsRes.json();
    expect(analyticsBody.totalVisitsAllTime).toBe(3);
    expect(analyticsBody.totalClicksAllTime).toBe(1);

    // 8. Deleting a link leaves the QR code intact
    const delRes = await fetch(
      `${baseUrl}/api/admin/businesses/${business.id}/links/${createdLinks[2].id}`,
      {
        method: 'DELETE',
        headers: { Authorization: 'Bearer admin-token' },
      }
    );
    expect(delRes.status).toBe(200);
    expect(memDb.qrs.get(qrCode.publicCode)?.status).toBe('active');

    // 9. Unpublishing hides public Smart Hub (410) without leaking data, while Admin Preview still loads
    await fetch(`${baseUrl}/api/admin/businesses/${business.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({ isPublished: false }),
    });

    const unpubPublic = await fetch(`${baseUrl}/api/public/business/${qrCode.publicCode}`);
    expect(unpubPublic.status).toBe(410);
    const unpubBody = await unpubPublic.json();
    expect(unpubBody.status).toBe('unpublished');
    expect(unpubBody.business).toBeNull();
    expect(unpubBody.links).toEqual([]);

    const adminPreviewRes = await fetch(
      `${baseUrl}/api/admin/businesses/${business.id}/preview`,
      { headers: { Authorization: 'Bearer admin-token' } }
    );
    expect(adminPreviewRes.status).toBe(200);
    const previewBody = await adminPreviewRes.json();
    expect(previewBody.isPreview).toBe(true);
    expect(previewBody.business.name).toBe('Chai House Bengaluru');

    // 10. Revoked QR returns 410 cleanly without exposing business details
    memDb.qrs.get(qrCode.publicCode)!.status = 'revoked';
    const revokedRes = await fetch(`${baseUrl}/api/public/business/${qrCode.publicCode}`);
    expect(revokedRes.status).toBe(410);
    const revokedBody = await revokedRes.json();
    expect(revokedBody.business).toBeNull();
  });
});
