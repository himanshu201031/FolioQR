import type { Metadata } from 'next';

export const SITE_NAME = 'FolioQR';
export const DEFAULT_TITLE = 'FolioQR — Dynamic QR Code & Commercial Print Platform';
export const DEFAULT_DESCRIPTION =
  'Create permanent dynamic QR codes for Google Reviews, social media, and custom HTTPS links with print-ready PDF and SVG exports.';

export function pageMetadata(options: {
  title: string;
  description: string;
  canonicalPath?: string;
  index?: boolean;
}): Metadata {
  const { title, description, canonicalPath, index = false } = options;
  return {
    title,
    description,
    robots: { index, follow: index },
    alternates: canonicalPath ? { canonical: canonicalPath } : undefined,
    openGraph: { type: 'website', siteName: SITE_NAME, title, description, url: canonicalPath },
    twitter: { card: 'summary_large_image', title, description },
  };
}
