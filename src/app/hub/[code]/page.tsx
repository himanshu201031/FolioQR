import { pageMetadata } from '@/lib/seo.ts';
import { SmartHubPage } from '@/views/SmartHubPage.tsx';

export const metadata = pageMetadata({
  title: 'Business Smart Hub — FolioQR',
  description: 'Verified dynamic QR business smart hub and link directory.',
});

export default function Page() {
  return <SmartHubPage />;
}
