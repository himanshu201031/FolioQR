import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { isAdminPath, safeNextPath } from '../src/lib/validation/auth.ts';
import { hashPassword, verifyPassword } from '../src/server/security/password.ts';

const customer = {
  id: 2,
  uid: 'customer-1',
  email: 'customer@example.com',
  displayName: 'Customer One',
  role: 'customer' as const,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const admin = { ...customer, id: 1, uid: 'admin-1', email: 'admin@example.com', displayName: 'Admin', role: 'admin' as const };

vi.mock('../src/server/services/users.ts', async () => {
  const { HttpError } = await import('../src/server/errors.ts');
  return {
    verifyPasswordLogin: async (email: string, password: string) => {
      if (email === customer.email && password === 'correct-horse') return customer;
      return email === admin.email && password === 'admin-table-pw' ? admin : null;
    },
    createPasswordUser: async (input: { email: string }) => {
      if (input.email === admin.email) {
        throw new HttpError('An account with this email already exists. Try signing in instead.', 409);
      }
      return { ...customer, email: input.email };
    },
    upsertGoogleUser: async () => customer,
    updateUserDisplayName: async () => customer,
    updateAdminDisplayName: async () => admin,
    listAllUsers: async () => [customer],
  };
});

vi.mock('../src/server/session.ts', async () => {
  const actual = await vi.importActual<typeof import('../src/server/session.ts')>('../src/server/session.ts');
  return {
    ...actual,
    createSession: async (uid: string) => (uid === admin.uid ? 'admin-session-token' : 'session-token'),
    getSessionProfile: async (token: string) =>
      token === 'session-token' ? customer : token === 'admin-session-token' ? admin : null,
    deleteSession: async () => undefined,
  };
});

import { startAppServer } from './helpers/app-server.ts';

const SESSION = { Cookie: 'folioqr_session=session-token' };

const post = (body: unknown, headers: Record<string, string> = {}, method = 'POST') => ({
  method,
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

describe('Built-in authentication', () => {
  let server: http.Server;
  let baseUrl: string;
  const originalGoogleEnv = [process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET];

  beforeAll(async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    ({ server, baseUrl } = await startAppServer());
  });

  afterAll(async () => {
    [process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET] = originalGoogleEnv;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('hashes passwords with a per-user salt and verifies them', async () => {
    const first = await hashPassword('correct-horse');
    const second = await hashPassword('correct-horse');
    expect(first).not.toBe(second);
    expect(await verifyPassword('correct-horse', first)).toBe(true);
    expect(await verifyPassword('wrong-horse', first)).toBe(false);
    expect(await verifyPassword('correct-horse', 'not-a-hash')).toBe(false);
  });

  it('only accepts same-site post-login paths and recognises admin destinations', () => {
    expect(safeNextPath('/dashboard/qr-codes')).toBe('/dashboard/qr-codes');
    expect(safeNextPath('//evil.example')).toBeNull();
    expect(safeNextPath('/\\evil.example')).toBeNull();
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath(null)).toBeNull();
    expect(isAdminPath('/admin')).toBe(true);
    expect(isAdminPath('/admin/users')).toBe(true);
    expect(isAdminPath('/administrator')).toBe(false);
    expect(isAdminPath('/dashboard')).toBe(false);
  });

  it('signs in with a password and sets an httpOnly session cookie', async () => {
    const bad = await fetch(`${baseUrl}/api/auth/login`, post({ email: customer.email, password: 'nope' }));
    expect(bad.status).toBe(401);
    expect(bad.headers.get('set-cookie')).toBeNull();

    const ok = await fetch(
      `${baseUrl}/api/auth/login`,
      post({ email: ' Customer@Example.com ', password: 'correct-horse' })
    );
    expect(ok.status).toBe(200);
    expect((await ok.json()).profile.uid).toBe('customer-1');
    const cookie = (ok.headers.get('set-cookie') ?? '').toLowerCase();
    expect(cookie).toContain('folioqr_session=session-token');
    expect(cookie).toContain('httponly');
    expect(cookie).toContain('samesite=lax');
  });

  it('validates sign-up input and never registers an admin address', async () => {
    const signup = (email: string, password: string) =>
      fetch(`${baseUrl}/api/auth/signup`, post({ name: 'New User', email, password }));

    expect((await signup('a@example.com', 'short')).status).toBe(400);
    expect((await signup('not-an-email', 'long-enough-pw')).status).toBe(400);
    expect((await signup(admin.email, 'long-enough-pw')).status).toBe(409);

    const created = await signup('new@example.com', 'long-enough-pw');
    expect(created.status).toBe(201);
    expect(created.headers.get('set-cookie')).toContain('folioqr_session=');
  });

  it('authenticates API calls from the session cookie and blocks cross-site writes', async () => {
    expect((await fetch(`${baseUrl}/api/me`)).status).toBe(401);
    expect((await fetch(`${baseUrl}/api/me`, { headers: { Cookie: 'folioqr_session=expired' } })).status).toBe(401);

    const me = await fetch(`${baseUrl}/api/me`, { headers: SESSION });
    expect(me.status).toBe(200);
    expect((await me.json()).profile.email).toBe(customer.email);

    const rename = (origin: string) =>
      fetch(`${baseUrl}/api/me`, post({ displayName: 'Renamed' }, { ...SESSION, Origin: origin }, 'PATCH'));
    expect((await rename('https://evil.example')).status).toBe(403);
    expect((await rename(baseUrl)).status).toBe(200);

    const forgedLogin = await fetch(
      `${baseUrl}/api/auth/login`,
      post({ email: customer.email, password: 'correct-horse' }, { Origin: 'https://evil.example' })
    );
    expect(forgedLogin.status).toBe(403);
  });

  it('grants the admin console only to accounts from the admins table', async () => {
    const asCustomer = await fetch(`${baseUrl}/api/admin/users`, { headers: SESSION });
    expect(asCustomer.status).toBe(403);

    const login = await fetch(`${baseUrl}/api/auth/login`, post({ email: admin.email, password: 'admin-table-pw' }));
    expect(login.status).toBe(200);
    expect((await login.json()).profile.role).toBe('admin');
    const adminCookie = login.headers.get('set-cookie')!.split(';')[0];
    expect(adminCookie).toBe('folioqr_session=admin-session-token');

    const asAdmin = await fetch(`${baseUrl}/api/admin/users`, { headers: { Cookie: adminCookie } });
    expect(asAdmin.status).toBe(200);
    expect((await asAdmin.json()).users).toHaveLength(1);
  });

  it('clears the session cookie on logout', async () => {
    const res = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: SESSION });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('folioqr_session=;');
  });

  it('runs the Google OAuth handshake with state + PKCE and rejects a forged callback', async () => {
    const disabled = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
    expect(disabled.headers.get('location')).toContain('/login?error=google_unavailable');

    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';

    const start = await fetch(`${baseUrl}/api/auth/google?next=//evil.example`, { redirect: 'manual' });
    expect(start.status).toBe(307);
    const authUrl = new URL(start.headers.get('location')!);
    expect(authUrl.origin).toBe('https://accounts.google.com');
    expect(authUrl.searchParams.get('redirect_uri')).toBe(`${baseUrl}/api/auth/google/callback`);
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256');
    const state = authUrl.searchParams.get('state')!;
    expect(state.length).toBeGreaterThan(20);

    const handshakeCookie = start.headers.get('set-cookie')!.split(';')[0];
    const handshake = JSON.parse(Buffer.from(handshakeCookie.split('=')[1], 'base64url').toString());
    expect(handshake.state).toBe(state);
    expect(handshake.next).toBeNull();

    const forged = await fetch(`${baseUrl}/api/auth/google/callback?code=abc&state=forged`, {
      redirect: 'manual',
      headers: { Cookie: handshakeCookie },
    });
    expect(forged.headers.get('location')).toContain('/login?error=google_failed');
    expect(forged.headers.get('set-cookie')).not.toContain('folioqr_session');

    const missingCookie = await fetch(`${baseUrl}/api/auth/google/callback?code=abc&state=${state}`, {
      redirect: 'manual',
    });
    expect(missingCookie.headers.get('location')).toContain('/login?error=google_failed');
  });
});
