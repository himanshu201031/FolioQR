import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { resolvePublicOrigin } from '../server/origin.ts';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = resolvePublicOrigin(await headers());
  return [
    { url: `${origin}/`, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${origin}/login`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${origin}/signup`, changeFrequency: 'monthly', priority: 0.7 },
  ];
}
