import type { ReactNode } from 'react';
import { RouteGuard } from '@/components/auth/RouteGuard.tsx';
import { pageMetadata } from '@/lib/seo.ts';

export const metadata = pageMetadata({
  title: 'Admin Console — FolioQR',
  description: 'FolioQR administrative operations, batch fulfillment, and audit logs.',
});

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <RouteGuard adminOnly>{children}</RouteGuard>;
}
