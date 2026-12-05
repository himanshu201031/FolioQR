import { Suspense } from 'react';
import { RouteSpinner } from '@/components/RouteSpinner.tsx';
import { pageMetadata } from '@/lib/seo.ts';
import { LoginPage } from '@/views/LoginPage.tsx';

export const metadata = pageMetadata({
  title: 'Sign In — FolioQR',
  description:
    'Sign in to manage your dynamic QR codes, update HTTPS destinations without reprinting, and export print-ready cards.',
  canonicalPath: '/login',
  index: true,
});

export default function Page() {
  return (
    <Suspense fallback={<RouteSpinner />}>
      <LoginPage />
    </Suspense>
  );
}
