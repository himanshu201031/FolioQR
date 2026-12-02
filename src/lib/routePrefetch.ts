const ROUTE_LOADERS: Record<string, () => Promise<unknown>> = {
  '/': () => import('../pages/LandingPage.tsx'),
  '/login': () => import('../pages/LoginPage.tsx'),
  '/signin': () => import('../pages/LoginPage.tsx'),
  '/signup': () => import('../pages/SignUpPage.tsx'),
  '/dashboard': () => import('../pages/customer/CustomerOverviewPage.tsx'),
  '/dashboard/business': () => import('../pages/customer/CustomerBusinessPage.tsx'),
  '/dashboard/qr-codes': () => import('../pages/customer/CustomerQrListPage.tsx'),
  '/dashboard/generator': () => import('../pages/customer/DynamicQrGeneratorPage.tsx'),
  '/dashboard/analytics': () => import('../components/AnalyticsPanel.tsx'),
  '/dashboard/profile': () => import('../pages/customer/CustomerProfilePage.tsx'),
  '/admin': () => import('../pages/admin/AdminOverviewPage.tsx'),
  '/admin/businesses': () => import('../pages/admin/AdminBusinessesPage.tsx'),
  '/admin/businesses/links': () => import('../pages/admin/AdminBusinessLinksPage.tsx'),
  '/admin/categories': () => import('../pages/admin/AdminCategoryTagsPage.tsx'),
  '/admin/ai-ops': () => import('../pages/admin/AdminAiOpsPage.tsx'),
  '/admin/google-reviews': () => import('../pages/admin/AdminCategoryPage.tsx'),
  '/admin/social-media': () => import('../pages/admin/AdminCategoryPage.tsx'),
  '/admin/custom-urls': () => import('../pages/admin/AdminCategoryPage.tsx'),
  '/admin/change-requests': () => import('../pages/admin/AdminChangeRequestsPage.tsx'),
  '/admin/batches': () => import('../pages/admin/AdminBatchesPage.tsx'),
  '/admin/analytics': () => import('../components/AnalyticsPanel.tsx'),
  '/admin/users': () => import('../pages/admin/AdminUsersPage.tsx'),
  '/admin/templates': () => import('../pages/admin/AdminTemplatesPage.tsx'),
  '/admin/audit-logs': () => import('../pages/admin/AdminAuditLogsPage.tsx'),
};

const prefetched = new Set<string>();

export function prefetchRoute(path: string): void {
  if (prefetched.has(path)) return;
  const loader = ROUTE_LOADERS[path];
  if (!loader) return;
  prefetched.add(path);
  loader().catch(() => {
    prefetched.delete(path);
  });
}
