import express from 'express';
import http from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = {
  qrByCode: new Map<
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
    }
  >(),
  activatedOnce: false,
  currentUserRole: 'customer' as 'customer' | 'admin',
  currentUserUid: 'customer-1',
};

vi.mock('../src/server/middleware/auth.ts', () => ({
  optionalAuth: (req: any, _res: any, next: any) => {
    if (req.headers.authorization === 'Bearer customer-token') {
      req.profile = {
        id: 2,
        uid: 'customer-1',
        email: 'customer@example.com',
        displayName: 'Customer One',
        role: 'customer',
      };
    } else if (req.headers.authorization === 'Bearer admin-token') {
      req.profile = {
        id: 1,
        uid: 'admin-1',
        email: 'admin@example.com',
        displayName: 'Super Admin',
        role: 'admin',
      };
    }
    next();
  },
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

vi.mock('../src/server/services/qr-codes.ts', async () => {
  const actual = await vi.importActual<typeof import('../src/server/services/qr-codes.ts')>(
    '../src/server/services/qr-codes.ts'
  );
  return {
    ...actual,
    getPublicQrByCode: async (code: string) => {
      const record = mockState.qrByCode.get(code.toUpperCase());
      if (!record) return { found: false, publicCode: code.toUpperCase() };
      return {
        found: true,
        publicCode: record.publicCode,
        category: record.category as any,
        platform: record.platform as any,
        status: record.status as any,
        destinationUrl: record.status === 'active' ? record.destinationUrl : null,
        businessName: record.businessName,
        destinationLabel: record.destinationLabel,
      };
    },
    activateQrCode: async (params: any) => {
      const record = mockState.qrByCode.get(params.publicCode.toUpperCase());
      if (!record) throw new actual.DomainError('QR code not found.', 404);
      if (record.status !== 'unconfigured' || record.destinationUrl !== null) {
        throw new actual.DomainError('This QR code has already been configured.', 409);
      }
      if (params.activationCode !== 'ACT-VALID-CODE-9999' && params.requester?.uid !== record.ownerUid) {
        throw new actual.DomainError('Invalid activation code.', 403);
      }
      record.status = 'active';
      record.destinationUrl = params.destinationUrl;
      return record as any;
    },
    getQrByIdForUser: async (idOrCode: string | number, requester: any) => {
      const target = Array.from(mockState.qrByCode.values()).find((r) => r.id === Number(idOrCode));
      if (!target) throw new actual.DomainError('QR code not found.', 404);
      if (requester.role !== 'admin' && target.ownerUid !== requester.uid) {
        throw new actual.DomainError('You do not have permission to view this QR code.', 403);
      }
      return {
        qrCode: target as any,
        template: null,
        changeLogs: [],
        activationCredentials: [],
      };
    },
    adminUpdateDestination: async (params: any) => {
      if (params.admin.role !== 'admin') {
        throw new actual.DomainError('Only the Super Admin can modify saved destinations.', 403);
      }
      const target = Array.from(mockState.qrByCode.values()).find((r) => r.id === params.id);
      if (!target) throw new actual.DomainError('QR code not found.', 404);
      target.destinationUrl = params.destinationUrl;
      return target as any;
    },
  };
});

import { createApiRouter } from '../src/server/app.ts';

describe('Public resolver, first-save locking, and role boundaries', () => {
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
    mockState.qrByCode.clear();
    mockState.qrByCode.set('ACTIVE01', {
      id: 1,
      publicCode: 'ACTIVE01',
      category: 'custom_url',
      platform: null,
      ownerUid: 'customer-1',
      status: 'active',
      destinationUrl: 'https://approved-menu.example/dinner',
      businessName: 'Harbor Bistro',
      destinationLabel: 'Dinner Menu',
    });
    mockState.qrByCode.set('UNCONF01', {
      id: 2,
      publicCode: 'UNCONF01',
      category: 'custom_url',
      platform: null,
      ownerUid: 'other-customer',
      status: 'unconfigured',
      destinationUrl: null,
      businessName: null,
      destinationLabel: null,
    });
    mockState.qrByCode.set('DISABL01', {
      id: 3,
      publicCode: 'DISABL01',
      category: 'google_review',
      platform: null,
      ownerUid: 'customer-1',
      status: 'disabled',
      destinationUrl: 'https://g.page/r/demo/review',
      businessName: 'Disabled Co',
      destinationLabel: null,
    });
  });

  it('resolves active QR with temporary 307 no-cache redirect and ignores ?url= open-redirect params', async () => {
    const res = await fetch(`${baseUrl}/q/ACTIVE01?url=https://evil.example&redirect=https://evil.example`, {
      redirect: 'manual',
    });
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://approved-menu.example/dinner');
    expect(res.headers.get('cache-control')).toContain('no-store');
  });

  it('returns 404 for unknown codes and 410 for disabled codes without redirecting', async () => {
    const unknownRes = await fetch(`${baseUrl}/q/NOPE9999`, { redirect: 'manual' });
    expect(unknownRes.status).toBe(404);
    expect(unknownRes.headers.get('location')).toBeNull();

    const disabledRes = await fetch(`${baseUrl}/q/DISABL01`, { redirect: 'manual' });
    expect(disabledRes.status).toBe(410);
    expect(disabledRes.headers.get('location')).toBeNull();
  });

  it('prevents unauthenticated first-scan hijacking without a valid activation secret and locks after first save', async () => {
    const badRes = await fetch(`${baseUrl}/api/public/qr/UNCONF01/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destinationUrl: 'https://hijack.example',
        activationCode: 'ACT-WRONG-0000-0000',
      }),
    });
    expect(badRes.status).toBe(403);

    const okRes = await fetch(`${baseUrl}/api/public/qr/UNCONF01/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destinationUrl: 'https://legitimate-owner.example',
        activationCode: 'ACT-VALID-CODE-9999',
      }),
    });
    expect(okRes.status).toBe(200);

    const secondAttempt = await fetch(`${baseUrl}/api/public/qr/UNCONF01/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        destinationUrl: 'https://overwrite.example',
        activationCode: 'ACT-VALID-CODE-9999',
      }),
    });
    expect(secondAttempt.status).toBe(409);
  });

  it('enforces owner isolation and Admin-only destination editing', async () => {
    // customer-1 cannot view other-customer's QR (id=2)
    const crossOwner = await fetch(`${baseUrl}/api/qr-codes/2`, {
      headers: { Authorization: 'Bearer customer-token' },
    });
    expect(crossOwner.status).toBe(403);

    // customer-1 cannot call Admin destination override even on their own QR (id=1)
    const customerOverride = await fetch(`${baseUrl}/api/admin/qr-codes/1/destination`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer customer-token',
      },
      body: JSON.stringify({
        destinationUrl: 'https://new-dest.example',
        reason: 'Trying to bypass lock',
      }),
    });
    expect(customerOverride.status).toBe(403);

    // Super Admin can update the destination and subsequent /q/ACTIVE01 reflects it
    const adminOverride = await fetch(`${baseUrl}/api/admin/qr-codes/1/destination`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer admin-token',
      },
      body: JSON.stringify({
        destinationUrl: 'https://updated-menu.example/spring',
        reason: 'Spring menu rollout',
      }),
    });
    expect(adminOverride.status).toBe(200);

    const updatedRedirect = await fetch(`${baseUrl}/q/ACTIVE01`, { redirect: 'manual' });
    expect(updatedRedirect.status).toBe(307);
    expect(updatedRedirect.headers.get('location')).toBe('https://updated-menu.example/spring');
  });
});
