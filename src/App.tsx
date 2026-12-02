/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { Loader2 } from 'lucide-react';
import { Suspense, lazy, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Preloader } from './components/Preloader.tsx';
import { SeoHead } from './components/SeoHead.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';

const LandingPage = lazy(() =>
  import('./pages/LandingPage.tsx').then((m) => ({ default: m.LandingPage }))
);
const LoginPage = lazy(() =>
  import('./pages/LoginPage.tsx').then((m) => ({ default: m.LoginPage }))
);
const SignUpPage = lazy(() =>
  import('./pages/SignUpPage.tsx').then((m) => ({ default: m.SignUpPage }))
);
const PublicResolverPage = lazy(() =>
  import('./pages/PublicResolverPage.tsx').then((m) => ({ default: m.PublicResolverPage }))
);
const SmartHubPage = lazy(() =>
  import('./pages/SmartHubPage.tsx').then((m) => ({ default: m.SmartHubPage }))
);
const ReviewChoicePage = lazy(() =>
  import('./pages/ReviewChoicePage.tsx').then((m) => ({ default: m.ReviewChoicePage }))
);
const ReviewAssistantPage = lazy(() =>
  import('./pages/ReviewAssistantPage.tsx').then((m) => ({ default: m.ReviewAssistantPage }))
);

const CustomerOverviewPage = lazy(() =>
  import('./pages/customer/CustomerOverviewPage.tsx').then((m) => ({
    default: m.CustomerOverviewPage,
  }))
);
const CustomerQrListPage = lazy(() =>
  import('./pages/customer/CustomerQrListPage.tsx').then((m) => ({
    default: m.CustomerQrListPage,
  }))
);
const CustomerQrDetailPage = lazy(() =>
  import('./pages/customer/CustomerQrDetailPage.tsx').then((m) => ({
    default: m.CustomerQrDetailPage,
  }))
);
const DynamicQrGeneratorPage = lazy(() =>
  import('./pages/customer/DynamicQrGeneratorPage.tsx').then((m) => ({
    default: m.DynamicQrGeneratorPage,
  }))
);
const CustomerProfilePage = lazy(() =>
  import('./pages/customer/CustomerProfilePage.tsx').then((m) => ({
    default: m.CustomerProfilePage,
  }))
);
const CustomerBusinessPage = lazy(() =>
  import('./pages/customer/CustomerBusinessPage.tsx').then((m) => ({
    default: m.CustomerBusinessPage,
  }))
);

const AdminOverviewPage = lazy(() =>
  import('./pages/admin/AdminOverviewPage.tsx').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminCategoryPage = lazy(() =>
  import('./pages/admin/AdminCategoryPage.tsx').then((m) => ({ default: m.AdminCategoryPage }))
);
const AdminQrDetailPage = lazy(() =>
  import('./pages/admin/AdminQrDetailPage.tsx').then((m) => ({ default: m.AdminQrDetailPage }))
);
const AdminBatchesPage = lazy(() =>
  import('./pages/admin/AdminBatchesPage.tsx').then((m) => ({ default: m.AdminBatchesPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/admin/AdminUsersPage.tsx').then((m) => ({ default: m.AdminUsersPage }))
);
const AdminTemplatesPage = lazy(() =>
  import('./pages/admin/AdminTemplatesPage.tsx').then((m) => ({ default: m.AdminTemplatesPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import('./pages/admin/AdminAuditLogsPage.tsx').then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminChangeRequestsPage = lazy(() =>
  import('./pages/admin/AdminChangeRequestsPage.tsx').then((m) => ({
    default: m.AdminChangeRequestsPage,
  }))
);
const AdminBusinessesPage = lazy(() =>
  import('./pages/admin/AdminBusinessesPage.tsx').then((m) => ({ default: m.AdminBusinessesPage }))
);
const AdminBusinessLinksPage = lazy(() =>
  import('./pages/admin/AdminBusinessLinksPage.tsx').then((m) => ({
    default: m.AdminBusinessLinksPage,
  }))
);
const AdminCategoryTagsPage = lazy(() =>
  import('./pages/admin/AdminCategoryTagsPage.tsx').then((m) => ({
    default: m.AdminCategoryTagsPage,
  }))
);
const AdminAiOpsPage = lazy(() =>
  import('./pages/admin/AdminAiOpsPage.tsx').then((m) => ({ default: m.AdminAiOpsPage }))
);

const WorkspaceShell = lazy(() =>
  import('./components/WorkspaceShell.tsx').then((m) => ({ default: m.WorkspaceShell }))
);
const AnalyticsPanel = lazy(() =>
  import('./components/AnalyticsPanel.tsx').then((m) => ({ default: m.AnalyticsPanel }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-black flex items-center justify-center text-sm text-white/60 gap-2">
      <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
      <span>Loading workspace…</span>
    </div>
  );
}

function RequireAuthGuard({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth();
  const location = useLocation();

  if (loading && !profile) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-sm text-white/60 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
        <span>Verifying session…</span>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }

  return <>{children}</>;
}

function RequireAdminGuard({ children }: { children: ReactNode }) {
  const { profile, loading } = useAuth();
  const location = useLocation();

  if (loading && !profile) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center text-sm text-white/60 gap-2">
        <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
        <span>Verifying admin privileges…</span>
      </div>
    );
  }

  if (!profile) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (profile.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function ScrollToTopOnNavigate() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppRoutes() {
  return (
    <>
      <ScrollToTopOnNavigate />
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signin" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/q/:code" element={<PublicResolverPage />} />
          <Route path="/hub/:code" element={<SmartHubPage />} />
          <Route path="/review/:code" element={<ReviewChoicePage />} />
          <Route path="/review/:code/assistant" element={<ReviewAssistantPage />} />
          <Route path="/activate/:code" element={<PublicResolverPage />} />

          {/* Customer Routes */}
          <Route
            path="/dashboard"
            element={
              <RequireAuthGuard>
                <CustomerOverviewPage />
              </RequireAuthGuard>
            }
          />
          <Route
            path="/dashboard/qr-codes"
            element={
              <RequireAuthGuard>
                <CustomerQrListPage />
              </RequireAuthGuard>
            }
          />
          <Route
            path="/dashboard/qr-codes/:id"
            element={
              <RequireAuthGuard>
                <CustomerQrDetailPage />
              </RequireAuthGuard>
            }
          />
          <Route
            path="/dashboard/generator"
            element={
              <RequireAuthGuard>
                <DynamicQrGeneratorPage />
              </RequireAuthGuard>
            }
          />
          <Route
            path="/dashboard/profile"
            element={
              <RequireAuthGuard>
                <CustomerProfilePage />
              </RequireAuthGuard>
            }
          />
          <Route
            path="/dashboard/business"
            element={
              <RequireAuthGuard>
                <CustomerBusinessPage />
              </RequireAuthGuard>
            }
          />
          <Route
            path="/dashboard/analytics"
            element={
              <RequireAuthGuard>
                <WorkspaceShell mode="customer" breadcrumb="Dashboard / Analytics">
                  <AnalyticsPanel mode="customer" />
                </WorkspaceShell>
              </RequireAuthGuard>
            }
          />

          {/* Super Admin Routes */}
          <Route
            path="/admin"
            element={
              <RequireAdminGuard>
                <AdminOverviewPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/google-reviews"
            element={
              <RequireAdminGuard>
                <AdminCategoryPage category="google_review" />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/social-media"
            element={
              <RequireAdminGuard>
                <AdminCategoryPage category="social_media" />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/custom-urls"
            element={
              <RequireAdminGuard>
                <AdminCategoryPage category="custom_url" />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/qr-codes/:id"
            element={
              <RequireAdminGuard>
                <AdminQrDetailPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/batches"
            element={
              <RequireAdminGuard>
                <AdminBatchesPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/users"
            element={
              <RequireAdminGuard>
                <AdminUsersPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/templates"
            element={
              <RequireAdminGuard>
                <AdminTemplatesPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/audit-logs"
            element={
              <RequireAdminGuard>
                <AdminAuditLogsPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/change-requests"
            element={
              <RequireAdminGuard>
                <AdminChangeRequestsPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/businesses"
            element={
              <RequireAdminGuard>
                <AdminBusinessesPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/businesses/:businessId/links"
            element={
              <RequireAdminGuard>
                <AdminBusinessLinksPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/categories"
            element={
              <RequireAdminGuard>
                <AdminCategoryTagsPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/ai-ops"
            element={
              <RequireAdminGuard>
                <AdminAiOpsPage />
              </RequireAdminGuard>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <RequireAdminGuard>
                <WorkspaceShell mode="admin" breadcrumb="Admin / Analytics">
                  <AnalyticsPanel mode="admin" />
                </WorkspaceShell>
              </RequireAdminGuard>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <SeoHead />
        <Preloader />
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
