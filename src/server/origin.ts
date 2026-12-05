import { configuredAppUrl } from '../lib/app-url.ts';
import { HttpError } from './errors.ts';

export function resolvePublicOrigin(headers: Headers): string {
  const configured = configuredAppUrl();
  if (configured) return configured;
  const rawProto = headers.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
  const proto = rawProto === 'https' ? 'https' : 'http';
  const rawHost = headers.get('x-forwarded-host') || headers.get('host') || 'localhost:3000';
  const firstHost = rawHost.split(',')[0].trim();
  const safeHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(firstHost) ? firstHost : 'localhost:3000';
  return `${proto}://${safeHost}`;
}

// CSRF defence on top of SameSite=Lax cookies: browser writes must come from our own pages.
// Requests without an Origin header come from non-browser clients, which carry no ambient cookies.
export function assertSameOrigin(request: Request): void {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  const origin = request.headers.get('origin');
  if (!origin) return;
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim();
  if (URL.parse(origin)?.host !== host && origin !== configuredAppUrl()) {
    throw new HttpError('Cross-site request blocked.', 403);
  }
}
