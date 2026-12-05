import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import {
  recordScanForPublicCode,
  resolvePublicPageStatus,
  resolvePublicQr,
} from './server/public-resolver.ts';

const QR_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function isPrefetch(request: NextRequest): boolean {
  return (
    request.headers.has('next-router-prefetch') ||
    request.headers.get('purpose') === 'prefetch' ||
    request.headers.get('sec-purpose')?.includes('prefetch') === true
  );
}

function renderPage(request: NextRequest, status: number, headers: Record<string, string>): NextResponse {
  return status === 200
    ? NextResponse.next({ headers })
    : NextResponse.rewrite(request.nextUrl, { status, headers });
}

export async function proxy(request: NextRequest, event: NextFetchEvent): Promise<NextResponse> {
  const [section, rawCode] = request.nextUrl.pathname.split('/').filter(Boolean);
  const code = safeDecode(rawCode ?? '');

  if (section !== 'q') {
    return renderPage(request, await resolvePublicPageStatus(code), { 'Cache-Control': 'no-store' });
  }

  const decision = await resolvePublicQr(code);
  if ((decision.kind === 'redirect' || decision.active) && !isPrefetch(request)) {
    event.waitUntil(
      recordScanForPublicCode(decision.publicCode, request.headers.get('user-agent') ?? undefined).catch(
        (error) => console.error('Failed to record QR scan event:', error)
      )
    );
  }

  if (decision.kind === 'redirect') {
    return NextResponse.redirect(decision.destinationUrl, { status: 307, headers: QR_CACHE_HEADERS });
  }
  return renderPage(request, decision.statusCode, QR_CACHE_HEADERS);
}

export const config = {
  matcher: ['/q/:code', '/hub/:code', '/review/:code', '/review/:code/assistant'],
};
