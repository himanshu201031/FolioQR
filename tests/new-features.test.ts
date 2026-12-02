import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createChangeRequestSchema,
  insertSheetPdfSchema,
  reviewChangeRequestSchema,
} from '../src/lib/validation/qr.ts';
import {
  generateActivationInsertSheetPdf,
  generateSingleTemplatePdf,
} from '../src/server/services/print-export.ts';
import { generateTemplateCompositeSvg } from '../src/server/services/qr-render.ts';
import {
  clampElementToCardBounds,
  clampQrPlacement,
  createTextBoxElement,
} from '../src/components/PrintCardTemplate.tsx';
import { getCardSpecByTheme } from '../src/lib/reviewPrintCards.ts';
import { buildStickerSvgString, CARD_STICKERS } from '../src/lib/cardStickers.ts';

const changeReqState = {
  requests: new Map<
    number,
    {
      id: number;
      qrCodeId: number;
      requesterUid: string;
      requesterEmail: string;
      requestedUrl: string;
      requestedPlatform: string | null;
      reason: string;
      status: 'pending' | 'approved' | 'rejected';
      adminNote: string | null;
      reviewedByUid: string | null;
      reviewedAt: Date | null;
      createdAt: Date;
    }
  >(),
  nextId: 1,
};

vi.mock('../src/server/middleware/auth.ts', () => ({
  optionalAuth: (_req: any, _res: any, next: any) => next(),
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers.authorization === 'Bearer customer-token') {
      req.profile = {
        id: 2,
        uid: 'customer-1',
        email: 'customer@example.com',
        displayName: 'Customer One',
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

vi.mock('../src/server/services/change-requests.ts', async () => {
  const { DomainError } = await import('../src/server/services/qr-codes.ts');
  return {
    submitDestinationChangeRequest: async (params: any) => {
      if (params.qrCodeId === 999) {
        throw new DomainError(
          'You do not have permission to request changes for this QR code.',
          403
        );
      }
      const id = changeReqState.nextId++;
      const row = {
        id,
        qrCodeId: params.qrCodeId,
        requesterUid: params.requester.uid,
        requesterEmail: params.requester.email,
        requestedUrl: params.requestedUrl,
        requestedPlatform: params.requestedPlatform ?? null,
        reason: params.reason,
        status: 'pending' as const,
        adminNote: null,
        reviewedByUid: null,
        reviewedAt: null,
        createdAt: new Date(),
      };
      changeReqState.requests.set(id, row);
      return row;
    },
    listChangeRequestsForQr: async (qrCodeId: number, requester: any) => {
      if (qrCodeId === 999 && requester.role !== 'admin') {
        throw new DomainError('Permission denied.', 403);
      }
      return Array.from(changeReqState.requests.values()).filter((r) => r.qrCodeId === qrCodeId);
    },
    listAllChangeRequests: async (_admin: any, statusFilter?: string) => {
      return Array.from(changeReqState.requests.values())
        .filter((r) => !statusFilter || r.status === statusFilter)
        .map((r) => ({
          ...r,
          publicCode: 'ACTIVE01',
          category: 'custom_url',
          currentDestinationUrl: 'https://old.example.com',
          businessName: 'Harbor Bistro',
        }));
    },
    reviewChangeRequest: async (params: any) => {
      const existing = changeReqState.requests.get(params.requestId);
      if (!existing) throw new DomainError('Change request not found.', 404);
      if (existing.status !== 'pending') {
        throw new DomainError(`This change request has already been ${existing.status}.`, 409);
      }
      const updated = {
        ...existing,
        status: params.decision,
        adminNote: params.adminNote ?? null,
        reviewedByUid: params.admin.uid,
        reviewedAt: new Date(),
      };
      changeReqState.requests.set(params.requestId, updated);
      return updated;
    },
  };
});

vi.mock('../src/server/services/analytics.ts', () => ({
  getAnalyticsSummary: async (params: { scope: 'admin' | 'customer'; uid?: string; days?: number }) => ({
    days: params.days ?? 14,
    totalCodes: params.scope === 'admin' ? 24 : 3,
    totalScansAllTime: params.scope === 'admin' ? 420 : 48,
    totalScansInWindow: params.scope === 'admin' ? 120 : 18,
    dailySeries: [{ date: '2026-11-21', scans: params.scope === 'admin' ? 15 : 4 }],
    byCategory: [
      { category: 'google_review', codes: 1, scans: 20 },
      { category: 'social_media', codes: 1, scans: 18 },
      { category: 'custom_url', codes: 1, scans: 10 },
    ],
    byDevice: [
      { deviceType: 'mobile', scans: 40 },
      { deviceType: 'desktop', scans: 8 },
    ],
    topCodes: [],
  }),
}));

import { createApiRouter } from '../src/server/app.ts';

describe('Change requests, scan analytics, and printable insert sheet PDF', () => {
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
    changeReqState.requests.clear();
    changeReqState.nextId = 1;
  });

  it('validates change request, review, and insert sheet schemas strictly', () => {
    expect(
      createChangeRequestSchema.safeParse({
        requestedUrl: 'https://new-menu.example/winter',
        reason: 'Seasonal winter menu launch',
      }).success
    ).toBe(true);

    expect(
      createChangeRequestSchema.safeParse({
        requestedUrl: 'https://new-menu.example',
        reason: 'ok',
      }).success
    ).toBe(false);

    expect(
      reviewChangeRequestSchema.safeParse({
        decision: 'approved',
        adminNote: 'Verified domain ownership',
      }).success
    ).toBe(true);

    expect(
      insertSheetPdfSchema.safeParse({
        batchCode: 'BATCH-01',
        items: [{ publicCode: 'ABCD1234', oneTimeActivationSecret: 'ACT-1234-5678' }],
      }).success
    ).toBe(true);
  });

  it('generates a multi-page A4 activation insert sheet PDF starting with %PDF-', async () => {
    const items = Array.from({ length: 9 }, (_, i) => ({
      publicCode: `CODE000${i + 1}`,
      oneTimeActivationSecret: `ACT-9999-000${i + 1}`,
    }));
    const bytes = await generateActivationInsertSheetPdf({
      origin: 'https://folioqr.example',
      batchCode: 'BATCH-PRINT-01',
      items,
    });
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(2000);
    const header = Buffer.from(bytes.slice(0, 5)).toString('ascii');
    expect(header).toBe('%PDF-');
  });

  it('renders White and Black review print cards in SVG preview and PDF with dynamic QR replacement', async () => {
    const baseQr = {
      id: 77,
      publicCode: 'REVW7788',
      category: 'google_review',
      platform: null,
      ownerUid: 'customer-1',
      createdByUid: 'customer-1',
      businessId: null,
      hubMode: false,
      batchId: null,
      templateId: 7,
      status: 'active',
      destinationUrl: 'https://g.page/r/example/review',
      destinationLabel: 'Front Desk',
      businessName: 'Harbor Cafe',
      configuredByUid: 'customer-1',
      configuredAt: new Date(),
      scanCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    for (const variant of ['white_review_card', 'black_review_card'] as const) {
      const tpl = {
        id: variant === 'white_review_card' ? 7 : 8,
        slug: `test-${variant}`,
        name: variant,
        description: 'Review card',
        compatibleCategories: ['google_review'],
        widthMm: 90,
        heightMm: 90,
        qrXMm: 59,
        qrYMm: 34,
        qrSizeMm: 23,
        titleText: 'Review us on Google',
        subtitleText: 'Share feedback',
        ctaText: 'SCAN QR CODE',
        themeConfig: {
          backgroundHex: '#FFFFFF',
          accentHex: '#1D4ED8',
          textHex: '#0F172A',
          mutedTextHex: '#475569',
          borderHex: '#CBD5E1',
          layoutVariant: 'card' as const,
          cardImageVariant: variant,
        },
        version: 1,
        isPublished: true,
        hasBleedMarks: false,
        createdByUid: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const svg = await generateTemplateCompositeSvg({
        permanentUrl: 'https://folioqr.example/q/REVW7788',
        publicCode: 'REVW7788',
        template: tpl,
        businessName: 'Harbor Cafe',
      });
      expect(svg).toContain('data:image/png;base64,');
      expect(svg).toContain('REVW7788');

      const pdf = await generateSingleTemplatePdf({
        origin: 'https://folioqr.example',
        qr: baseQr,
        template: tpl,
      });
      expect(Buffer.from(pdf.slice(0, 5)).toString('ascii')).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(10000);
    }
  });

  it('enforces ownership on customer change requests and Admin-only approval', async () => {
    const unauth = await fetch(`${baseUrl}/api/qr-codes/1/change-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requestedUrl: 'https://updated.example/menu',
        reason: 'Rebranded website URL',
      }),
    });
    expect(unauth.status).toBe(401);

    const crossOwner = await fetch(`${baseUrl}/api/qr-codes/999/change-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer customer-token',
      },
      body: JSON.stringify({
        requestedUrl: 'https://updated.example/menu',
        reason: 'Rebranded website URL',
      }),
    });
    expect(crossOwner.status).toBe(403);

    const submitted = await fetch(`${baseUrl}/api/qr-codes/1/change-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer customer-token',
      },
      body: JSON.stringify({
        requestedUrl: 'https://updated.example/menu',
        reason: 'Rebranded website URL',
      }),
    });
    expect(submitted.status).toBe(201);
    const submittedBody = await submitted.json();
    const requestId = submittedBody.request.id;

    // Customer cannot access Admin change request queue or approve their own request
    const customerQueue = await fetch(`${baseUrl}/api/admin/change-requests`, {
      headers: { Authorization: 'Bearer customer-token' },
    });
    expect(customerQueue.status).toBe(403);

    const customerApprove = await fetch(
      `${baseUrl}/api/admin/change-requests/${requestId}/review`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer customer-token',
        },
        body: JSON.stringify({ decision: 'approved' }),
      }
    );
    expect(customerApprove.status).toBe(403);

    // Super Admin can list and approve
    const adminQueue = await fetch(`${baseUrl}/api/admin/change-requests?status=pending`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    expect(adminQueue.status).toBe(200);
    const queueBody = await adminQueue.json();
    expect(queueBody.requests).toHaveLength(1);

    const adminApprove = await fetch(
      `${baseUrl}/api/admin/change-requests/${requestId}/review`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer admin-token',
        },
        body: JSON.stringify({ decision: 'approved', adminNote: 'Approved for rollout' }),
      }
    );
    expect(adminApprove.status).toBe(200);
    const approvedBody = await adminApprove.json();
    expect(approvedBody.request.status).toBe('approved');
  });

  it('scopes analytics endpoints and restricts insert sheet PDF generation to Admin', async () => {
    const custAnalytics = await fetch(`${baseUrl}/api/analytics?days=7`, {
      headers: { Authorization: 'Bearer customer-token' },
    });
    expect(custAnalytics.status).toBe(200);
    const custData = await custAnalytics.json();
    expect(custData.totalCodes).toBe(3);

    const forbiddenAdminAnalytics = await fetch(`${baseUrl}/api/admin/analytics`, {
      headers: { Authorization: 'Bearer customer-token' },
    });
    expect(forbiddenAdminAnalytics.status).toBe(403);

    const adminAnalytics = await fetch(`${baseUrl}/api/admin/analytics?days=30`, {
      headers: { Authorization: 'Bearer admin-token' },
    });
    expect(adminAnalytics.status).toBe(200);
    const adminData = await adminAnalytics.json();
    expect(adminData.totalCodes).toBe(24);

    const customerPdf = await fetch(`${baseUrl}/api/admin/batches/insert-sheet.pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer customer-token',
      },
      body: JSON.stringify({
        batchCode: 'BATCH-01',
        items: [{ publicCode: 'ABCD1234', oneTimeActivationSecret: 'ACT-1234-5678' }],
      }),
    });
    expect(customerPdf.status).toBe(403);

    const adminPdf = await fetch(`${baseUrl}/api/admin/batches/insert-sheet.pdf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({
        batchCode: 'BATCH-01',
        items: [{ publicCode: 'ABCD1234', oneTimeActivationSecret: 'ACT-1234-5678' }],
      }),
    });
    expect(adminPdf.status).toBe(200);
    expect(adminPdf.headers.get('content-type')).toContain('application/pdf');
    const pdfBuf = new Uint8Array(await adminPdf.arrayBuffer());
    expect(Buffer.from(pdfBuf.slice(0, 5)).toString('ascii')).toBe('%PDF-');
  });

  it('clamps PrintCardTemplate QR placement strictly within card bounds and builds gradient-free stickers', () => {
    for (const theme of ['white', 'black'] as const) {
      const bounds = getCardSpecByTheme(theme).cardBounds;
      const topLeftClamped = clampQrPlacement({ x: -100, y: -50, size: 200 }, theme);
      expect(topLeftClamped.x).toBe(bounds.x);
      expect(topLeftClamped.y).toBe(bounds.y);
      expect(topLeftClamped.size).toBe(200);

      const bottomRightClamped = clampQrPlacement({ x: 2000, y: 2000, size: 220 }, theme);
      expect(bottomRightClamped.x).toBe(bounds.x + bounds.w - 220);
      expect(bottomRightClamped.y).toBe(bounds.y + bounds.h - 220);

      const sizeClamped = clampQrPlacement({ x: 300, y: 300, size: 999 }, theme);
      expect(sizeClamped.size).toBeLessThanOrEqual(440);
      const minSizeClamped = clampQrPlacement({ x: 300, y: 300, size: 10 }, theme);
      expect(minSizeClamped.size).toBeGreaterThanOrEqual(100);
    }

    expect(CARD_STICKERS.length).toBeGreaterThan(0);
    for (const sticker of CARD_STICKERS) {
      const svg = buildStickerSvgString(sticker.id, '#1D4ED8');
      expect(svg).toContain('<svg');
      expect(svg).toContain('</svg>');
      expect(svg).not.toMatch(/linearGradient|radialGradient/i);
    }

    const whiteBounds = getCardSpecByTheme('white').cardBounds;
    const createdText = createTextBoxElement('white', {
      text: 'Leave a 5-star review!',
      fontFamily: 'playfair',
      fontSize: 42,
      color: '#1D4ED8',
      x: -200,
      y: 2500,
    });
    expect(createdText.text).toBe('Leave a 5-star review!');
    expect(createdText.fontFamily).toBe('playfair');
    expect(createdText.fontSize).toBe(42);
    expect(createdText.color).toBe('#1D4ED8');
    expect(createdText.x).toBe(whiteBounds.x);
    expect(createdText.y).toBe(whiteBounds.y + whiteBounds.h - createdText.height);

    const clampedSize = clampElementToCardBounds(
      { ...createdText, fontSize: 120 },
      'black'
    );
    expect(clampedSize.type === 'text' && clampedSize.fontSize).toBe(72);
  });
});
