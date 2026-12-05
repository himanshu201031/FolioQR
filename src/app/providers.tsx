'use client';

import type { ReactNode } from 'react';
import { Preloader } from '../components/Preloader.tsx';
import { AuthProvider } from '../context/AuthContext.tsx';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <Preloader />
      {children}
    </AuthProvider>
  );
}
