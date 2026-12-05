'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { RouteSpinner } from '../RouteSpinner.tsx';

export function RouteGuard({ adminOnly = false, children }: { adminOnly?: boolean; children: ReactNode }) {
  const { profile, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const redirectTo = profile
    ? adminOnly && profile.role !== 'admin'
      ? '/dashboard'
      : null
    : loading
      ? null
      : `/login?next=${encodeURIComponent(pathname)}`;

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (!profile || redirectTo) {
    return <RouteSpinner label={adminOnly ? 'Verifying admin privileges…' : 'Verifying session…'} />;
  }

  return <>{children}</>;
}
