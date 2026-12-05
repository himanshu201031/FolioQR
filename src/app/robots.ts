import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { resolvePublicOrigin } from '../server/origin.ts';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = resolvePublicOrigin(await headers());
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/login', '/signup'],
      disallow: ['/api/', '/dashboard/', '/admin/', '/q/', '/hub/', '/review/', '/activate/'],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
