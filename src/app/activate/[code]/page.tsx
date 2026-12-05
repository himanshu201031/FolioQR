import { pageMetadata } from '@/lib/seo.ts';
import { PublicResolverPage } from '@/views/PublicResolverPage.tsx';

export const metadata = pageMetadata({
  title: 'Activate QR Code — FolioQR',
  description: 'Activate your printed FolioQR card and bind its live HTTPS destination.',
});

export default function Page() {
  return <PublicResolverPage />;
}
