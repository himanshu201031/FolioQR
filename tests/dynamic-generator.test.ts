import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  generateBatchUserSchema,
  updateBatchTemplateSchema,
} from '../src/lib/validation/qr.ts';

const generatorState = {
  batches: new Map<
    number,
    {
      id: number;
      batchCode: string;
      name: string;
      category: string;
      orderReference: string | null;
      quantityRequested: number;
      quantityCreated: number;
      createdByUid: string;
      createdAt: Date;
    }
  >(),
  itemsByBatch: new Map<number, any[]>(),
  nextBatchId: 1,
  nextQrId: 1,
};

vi.mock('../src/server/middleware/auth.ts', () => ({
  optionalAuth: (_req: any, _res: any, next: any) => next(),
  requireAuth: (req: any, res: any, next: any) => {
    if (req.headers.authorization === 'Bearer customer-1-token') {
      req.profile = {
        id: 2,
        uid: 'customer-1',
        email: 'customer1@example.com',
        displayName: 'Customer One',
        role: 'customer',
      };
      next();
      return;
    }
    if (req.headers.authorization === 'Bearer customer-2-token') {
      req.profile = {
        id: 3,
        uid: 'customer-2',
        email: 'customer2@example.com',
        displayName: 'Customer Two',
        role: 'customer',
      };
      next();
      return;
    }
    res.status(401).json({ error: 'Authentication required.' });
  },
  requireAdmin: (_req: any, res: any) => {
    res.status(403).json({ error: 'Administrator privileges required.' });
  },
}));

vi.mock('../src/server/services/templates.ts', async () => {
  const actual = await vi.importActual<typeof import('../src/server/services/templates.ts')>(
    '../src/server/services/templates.ts'
  );
  const sampleTemplate = {
    id: 1,
    slug: 'google-review-table-tent',
    name: 'Google Review Table Tent',
    description: 'Counter tent card',
    compatibleCategories: ['google_review', 'custom_url'],
    widthMm: 90,
    heightMm: 120,
    qrXMm: 20,
    qrYMm: 34,
    qrSizeMm: 50,
    titleText: 'Review Us on Google',
    subtitleText: 'Scan to share feedback',
    ctaText: 'Scan with camera',
    themeConfig: {
      backgroundHex: '#FFFFFF',
      accentHex: '#1D4ED8',
      textHex: '#0F172A',
      mutedTextHex: '#475569',
      borderHex: '#CBD5E1',
      layoutVariant: 'tent' as const,
    },
    version: 1,
    isPublished: true,
    hasBleedMarks: true,
    createdByUid: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  return {
    ...actual,
    getTemplateById: async (id: number) => (id === 1 ? sampleTemplate : null),
    getDefaultTemplateForCategory: async () => sampleTemplate,
    listTemplates: async () => [sampleTemplate],
  };
});

vi.mock('../src/server/services/qr-codes.ts', async () => {
  const actual = await vi.importActual<typeof import('../src/server/services/qr-codes.ts')>(
    '../src/server/services/qr-codes.ts'
  );
  return {
    ...actual,
    listBatchesForUser: async (requester: any) => {
      return Array.from(generatorState.batches.values()).filter(
        (b) => requester.role === 'admin' || b.createdByUid === requester.uid
      );
    },
    generateDynamicQrBatch: async (params: any) => {
      const batchId = generatorState.nextBatchId++;
      const batch = {
        id: batchId,
        batchCode: `BAT-TEST-${batchId}`,
        name: params.name,
        category: params.category,
        orderReference: null,
        quantityRequested: params.quantity,
        quantityCreated: params.quantity,
        createdByUid: params.actor.uid,
        createdAt: new Date(),
      };
      generatorState.batches.set(batchId, batch);

      const items = [];
      const rows = [];
      for (let i = 0; i < params.quantity; i++) {
        const qrId = generatorState.nextQrId++;
        const publicCode = `GEN${String(qrId).padStart(5, '0')}`;
        const qrCode = {
          id: qrId,
          publicCode,
          category: params.category,
          platform: params.platform ?? null,
          ownerUid: params.actor.uid,
          createdByUid: params.actor.uid,
          batchId,
          templateId: params.templateId ?? 1,
          status: params.destinationUrl ? 'active' : 'unconfigured',
          destinationUrl: params.destinationUrl ?? null,
          destinationLabel: params.destinationLabel ?? null,
          businessName: params.businessName ?? null,
          configuredByUid: params.destinationUrl ? params.actor.uid : null,
          configuredAt: params.destinationUrl ? new Date() : null,
          scanCount: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        rows.push(qrCode);
        items.push({
          qrCode,
          oneTimeActivationSecret: params.destinationUrl ? null : `ACT-TEST-${qrId}`,
        });
      }
      generatorState.itemsByBatch.set(batchId, rows);
      return { batch, items };
    },
    getBatchDetailForUser: async (batchId: number, requester: any) => {
      const batch = generatorState.batches.get(batchId);
      if (!batch) throw new actual.DomainError('Batch not found.', 404);
      if (requester.role !== 'admin' && batch.createdByUid !== requester.uid) {
        throw new actual.DomainError('You do not have permission to access this batch.', 403);
      }
      return {
        batch,
        items: generatorState.itemsByBatch.get(batchId) ?? [],
      };
    },
    updateBatchTemplateForUser: async (params: any) => {
      const batch = generatorState.batches.get(params.batchId);
      if (!batch) throw new actual.DomainError('Batch not found.', 404);
      if (params.requester.role !== 'admin' && batch.createdByUid !== params.requester.uid) {
        throw new actual.DomainError('You do not have permission to access this batch.', 403);
      }
      const items = generatorState.itemsByBatch.get(params.batchId) ?? [];
      for (const item of items) {
        item.templateId = params.templateId;
      }
      return {
        batch,
        template: { id: params.templateId, name: 'Google Review Table Tent' },
        updatedCount: items.length,
      };
    },
  };
});

import { createApiRouter } from '../src/server/app.ts';

describe('Dynamic QR Code Generator batch workflow & combined print exports', () => {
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
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  beforeEach(() => {
    generatorState.batches.clear();
    generatorState.itemsByBatch.clear();
    generatorState.nextBatchId = 1;
    generatorState.nextQrId = 1;
  });

  it('validates quantity bounds (1-100) and template placement schemas', () => {
    expect(
      generateBatchUserSchema.safeParse({
        name: 'Patio Tables',
        category: 'google_review',
        quantity: 12,
        templateId: 1,
      }).success
    ).toBe(true);

    expect(
      generateBatchUserSchema.safeParse({
        name: 'Zero Batch',
        category: 'google_review',
        quantity: 0,
      }).success
    ).toBe(false);

    expect(
      generateBatchUserSchema.safeParse({
        name: 'Oversized Batch',
        category: 'custom_url',
        quantity: 101,
      }).success
    ).toBe(false);

    expect(updateBatchTemplateSchema.safeParse({ templateId: 1 }).success).toBe(true);
  });

  it('generates N unique QR codes, enforces batch ownership, places into print template, and exports combined A4 PDF + ZIP + CSV', async () => {
    const unauth = await fetch(`${baseUrl}/api/batches/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', category: 'google_review', quantity: 4 }),
    });
    expect(unauth.status).toBe(401);

    // Customer 1 generates 4 unique dynamic QR codes
    const genRes = await fetch(`${baseUrl}/api/batches/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer customer-1-token',
      },
      body: JSON.stringify({
        name: 'Main Dining Tents',
        category: 'google_review',
        quantity: 4,
        templateId: 1,
        businessName: 'Harbor Bistro',
      }),
    });
    expect(genRes.status).toBe(201);
    const genData = await genRes.json();
    expect(genData.batch.quantityCreated).toBe(4);
    expect(genData.items).toHaveLength(4);
    const uniqueCodes = new Set(genData.items.map((i: any) => i.qrCode.publicCode));
    expect(uniqueCodes.size).toBe(4);

    const batchId = genData.batch.id;

    // Customer 2 cannot inspect, update template, or export Customer 1's batch
    const crossDetail = await fetch(`${baseUrl}/api/batches/${batchId}`, {
      headers: { Authorization: 'Bearer customer-2-token' },
    });
    expect(crossDetail.status).toBe(403);

    const crossExport = await fetch(`${baseUrl}/api/batches/${batchId}/export-a4.pdf`, {
      headers: { Authorization: 'Bearer customer-2-token' },
    });
    expect(crossExport.status).toBe(403);

    // Customer 1 updates template placement for all generated codes
    const tplUpdate = await fetch(`${baseUrl}/api/batches/${batchId}/template`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer customer-1-token',
      },
      body: JSON.stringify({ templateId: 1 }),
    });
    expect(tplUpdate.status).toBe(200);
    const tplBody = await tplUpdate.json();
    expect(tplBody.updatedCount).toBe(4);

    // Export combined A4 PDF
    const a4Res = await fetch(`${baseUrl}/api/batches/${batchId}/export-a4.pdf?templateId=1`, {
      headers: { Authorization: 'Bearer customer-1-token' },
    });
    expect(a4Res.status).toBe(200);
    expect(a4Res.headers.get('content-type')).toContain('application/pdf');
    const a4Bytes = new Uint8Array(await a4Res.arrayBuffer());
    expect(Buffer.from(a4Bytes.slice(0, 5)).toString('ascii')).toBe('%PDF-');

    // Export combined print package ZIP
    const zipRes = await fetch(`${baseUrl}/api/batches/${batchId}/export.zip?templateId=1`, {
      headers: { Authorization: 'Bearer customer-1-token' },
    });
    expect(zipRes.status).toBe(200);
    expect(zipRes.headers.get('content-type')).toContain('application/zip');
    const zipBytes = new Uint8Array(await zipRes.arrayBuffer());
    expect(Buffer.from(zipBytes.slice(0, 2)).toString('ascii')).toBe('PK');

    // Export inventory CSV (no activation secrets included)
    const csvRes = await fetch(`${baseUrl}/api/batches/${batchId}/inventory.csv`, {
      headers: { Authorization: 'Bearer customer-1-token' },
    });
    expect(csvRes.status).toBe(200);
    const csvText = await csvRes.text();
    expect(csvText).toContain('GEN00001');
    expect(csvText).not.toContain('ACT-TEST-');
  }, 20000);
});
