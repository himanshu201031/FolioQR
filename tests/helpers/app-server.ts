/// <reference types="vite/client" />
import http from 'node:http';
import { NextRequest, type NextFetchEvent } from 'next/server';
import { config as proxyConfig, proxy } from '../../src/proxy.ts';

type RouteHandler = (request: NextRequest, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
type RouteModule = Partial<Record<string, RouteHandler>>;

interface RouteEntry {
  pattern: RegExp;
  paramNames: string[];
  load: () => Promise<RouteModule>;
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Mirrors the App Router file-system convention: src/app/**/route.ts, with [param] dynamic segments.
const routes: RouteEntry[] = Object.entries(import.meta.glob<RouteModule>('../../src/app/**/route.ts'))
  .map(([file, load]) => {
    const segments = file.replace('../../src/app/', '').replace(/\/?route\.ts$/, '').split('/').filter(Boolean);
    const paramNames = segments.filter((s) => s.startsWith('[')).map((s) => s.slice(1, -1));
    const source = segments.map((s) => (s.startsWith('[') ? '([^/]+)' : escapeRegExp(s))).join('/');
    return { pattern: new RegExp(`^/${source}/?$`), paramNames, load };
  })
  // Static segments win over dynamic ones, as in Next.js
  .sort((a, b) => a.paramNames.length - b.paramNames.length);

const proxyPatterns = proxyConfig.matcher.map(
  (matcher) => new RegExp(`^${matcher.replace(/:[A-Za-z]+/g, '[^/]+')}/?$`)
);

async function dispatch(request: NextRequest): Promise<Response> {
  const { pathname } = request.nextUrl;

  if (proxyPatterns.some((pattern) => pattern.test(pathname))) {
    // A non-redirect proxy result means "render the page with this status"; the page itself is not rendered here.
    const event = { waitUntil: (promise: Promise<unknown>) => void promise } as unknown as NextFetchEvent;
    const response = await proxy(request, event);
    const headers = new Headers(response.headers);
    for (const name of [...headers.keys()]) {
      if (name.startsWith('x-middleware-')) headers.delete(name);
    }
    return new Response(null, { status: response.status, headers });
  }

  for (const route of routes) {
    const match = route.pattern.exec(pathname);
    if (!match) continue;
    const handler = (await route.load())[request.method];
    if (!handler) return new Response(null, { status: 405 });
    const params = Object.fromEntries(route.paramNames.map((name, i) => [name, decodeURIComponent(match[i + 1])]));
    return handler(request, { params: Promise.resolve(params) });
  }
  return new Response(null, { status: 404 });
}

export async function startAppServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const server = http.createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && chunks.length > 0;
      const request = new NextRequest(new URL(req.url ?? '/', `http://${req.headers.host}`), {
        method: req.method,
        headers: req.headers as Record<string, string>,
        body: hasBody ? Buffer.concat(chunks) : undefined,
      });
      const response = await dispatch(request);
      const headers: Record<string, string | string[]> = Object.fromEntries(response.headers);
      const cookies = response.headers.getSetCookie();
      if (cookies.length > 0) headers['set-cookie'] = cookies;
      res.writeHead(response.status, headers);
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error('Test app server error:', error);
      res.writeHead(500).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address !== 'object') throw new Error('Test server failed to bind a port.');
  return { server, baseUrl: `http://127.0.0.1:${address.port}` };
}
