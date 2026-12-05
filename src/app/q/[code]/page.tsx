import { pageMetadata } from '@/lib/seo.ts';
import { PublicResolverPage } from '@/views/PublicResolverPage.tsx';

export const metadata = pageMetadata({
  title: 'Business Smart Hub — FolioQR',
  description: 'Verified dynamic QR business smart hub and link directory.',
});

export default function Page() {
  return <PublicResolverPage />;
}
