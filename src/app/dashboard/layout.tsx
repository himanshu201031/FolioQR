import type { ReactNode } from 'react';
import { RouteGuard } from '@/components/auth/RouteGuard.tsx';
import { pageMetadata } from '@/lib/seo.ts';

export const metadata = pageMetadata({
  title: 'Dashboard — FolioQR',
  description: 'Manage dynamic QR codes, print templates, and scan performance.',
});

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <RouteGuard>{children}</RouteGuard>;
}
