import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { RouteSpinner } from '@/components/RouteSpinner.tsx';
import { pageMetadata } from '@/lib/seo.ts';
import { isAdminPath, safeNextPath } from '@/lib/validation/auth.ts';
import { SignUpPage } from '@/views/SignUpPage.tsx';

export const metadata = pageMetadata({
  title: 'Create Account — FolioQR',
  description:
    'Create your FolioQR account to generate dynamic QR codes, customize review cards, and track real-time scan analytics.',
  canonicalPath: '/signup',
  index: true,
});

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const nextPath = safeNextPath(typeof next === 'string' ? next : null);
  if (isAdminPath(nextPath)) {
    redirect(`/login?next=${encodeURIComponent(nextPath!)}`);
  }
  return (
    <Suspense fallback={<RouteSpinner />}>
      <SignUpPage />
    </Suspense>
  );
}
