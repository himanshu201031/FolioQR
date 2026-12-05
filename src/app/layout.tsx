import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { configuredAppUrl } from '../lib/app-url.ts';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, pageMetadata } from '../lib/seo.ts';
import './globals.css';
import { Providers } from './providers.tsx';

const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Caveat:wght@600;700&family=DM+Sans:ital,opsz,wght@0,9..40,400..700;1,9..40,400..700&family=JetBrains+Mono:wght@400;500;600&family=Outfit:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap';

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'FolioQR',
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'All',
  description: DEFAULT_DESCRIPTION,
  featureList: [
    'Permanent /q/[code] HTTP 307 dynamic routing',
    'Google Review & Social Media print-ready templates',
    'Batch A4 PDF, SVG, and CSV exports',
    'One-time scrypt-hashed activation credentials',
  ],
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

const appUrl = configuredAppUrl();

export const metadata: Metadata = {
  metadataBase: appUrl ? new URL(appUrl) : undefined,
  ...pageMetadata({ title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, index: true }),
};

export const viewport: Viewport = {
  themeColor: '#000000',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Loaded by family name (not next/font) because the canvas renderers reference "Outfit" etc. literally. */}
        <link href={GOOGLE_FONTS_URL} rel="stylesheet" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, '\\u003c') }}
        />
      </head>
      <body className="bg-black text-white antialiased selection:bg-[#68EF3F] selection:text-[#0B0B0C]">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
