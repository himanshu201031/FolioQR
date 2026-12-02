import {
  BarChart3,
  Building2,
  FileText,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Layers,
  Link2,
  LogOut,
  Menu,
  QrCode,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  User,
  Users,
  X,
} from 'lucide-react';
import { LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.tsx';
import { prefetchRoute } from '../lib/routePrefetch.ts';

interface NavItem {
  label: string;
  to: string;
  icon: typeof LayoutDashboard;
  iconColor: string;
}

const CUSTOMER_NAV: NavItem[] = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, iconColor: 'text-[#A9B2FF]' },
  { label: 'Smart Hub', to: '/dashboard/business', icon: Building2, iconColor: 'text-[#68EF3F]' },
  { label: 'My QR Codes', to: '/dashboard/qr-codes', icon: QrCode, iconColor: 'text-[#68EF3F]' },
  { label: 'QR Generator', to: '/dashboard/generator', icon: Layers, iconColor: 'text-[#FFB37A]' },
  { label: 'Analytics', to: '/dashboard/analytics', icon: BarChart3, iconColor: 'text-[#58B58C]' },
  { label: 'Profile', to: '/dashboard/profile', icon: User, iconColor: 'text-white/70' },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard, iconColor: 'text-[#68EF3F]' },
  { label: 'Businesses', to: '/admin/businesses', icon: Building2, iconColor: 'text-[#68EF3F]' },
  { label: 'Categories & Tags', to: '/admin/categories', icon: Tag, iconColor: 'text-[#FFB37A]' },
  { label: 'AI Operations', to: '/admin/ai-ops', icon: Sparkles, iconColor: 'text-[#68EF3F]' },
  { label: 'Google Reviews', to: '/admin/google-reviews', icon: Star, iconColor: 'text-[#FFB37A]' },
  { label: 'Social Media', to: '/admin/social-media', icon: Share2, iconColor: 'text-[#A9B2FF]' },
  { label: 'Custom URLs', to: '/admin/custom-urls', icon: Link2, iconColor: 'text-[#58B58C]' },
  { label: 'Change Requests', to: '/admin/change-requests', icon: Inbox, iconColor: 'text-[#FF6AA8]' },
  { label: 'Batches & Export', to: '/admin/batches', icon: Layers, iconColor: 'text-[#A9B2FF]' },
  { label: 'Analytics', to: '/admin/analytics', icon: BarChart3, iconColor: 'text-[#58B58C]' },
  { label: 'Users', to: '/admin/users', icon: Users, iconColor: 'text-white/75' },
  { label: 'Print Templates', to: '/admin/templates', icon: FolderKanban, iconColor: 'text-[#FFB37A]' },
  { label: 'Audit Logs', to: '/admin/audit-logs', icon: FileText, iconColor: 'text-white/60' },
];

export function WorkspaceShell(props: {
  mode: 'customer' | 'admin';
  breadcrumb: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const { mode, breadcrumb, action, children } = props;
  const { profile, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;

  const navItems = mode === 'admin' ? ADMIN_NAV : CUSTOMER_NAV;

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const renderNavLinks = (layoutPrefix: string) => (
    <nav className="space-y-1 px-3 py-4" aria-label="Workspace navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        const active =
          item.to === '/admin' || item.to === '/dashboard'
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);
        return (
          <Link
            key={item.to}
            to={item.to}
            onMouseEnter={() => prefetchRoute(item.to)}
            onFocus={() => prefetchRoute(item.to)}
            onClick={() => setMobileMenuOpen(false)}
            className={`relative flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
              active
                ? 'text-[#0B0B0C] font-semibold'
                : 'text-white/65 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            {active && (
              <m.span
                layoutId={reduceMotion ? undefined : `${layoutPrefix}-active-nav`}
                transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                className="absolute inset-0 rounded-xl bg-[#68EF3F]"
              />
            )}
            <Icon
              className={`relative z-10 w-4 h-4 shrink-0 ${active ? 'text-[#0B0B0C]' : item.iconColor}`}
              aria-hidden="true"
            />
            <span className="relative z-10">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <LazyMotion features={domAnimation}>
      <div className="min-h-screen flex bg-black text-white">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#070709] border-r border-white/[0.12]">
          <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.12]">
            <Link
              to="/"
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap"
            >
              <span className="grid size-7 place-items-center rounded-lg bg-[#68EF3F] text-[#0B0B0C]">
                <QrCode className="size-4" aria-hidden="true" />
              </span>
              <span>FolioQR</span>
            </Link>
            <span className="px-2 py-0.5 rounded-md bg-white/[0.08] border border-white/[0.12] font-mono text-[11px] font-medium text-white/70">
              {mode === 'admin' ? 'Admin' : 'Studio'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto">{renderNavLinks('desktop')}</div>

          <div className="p-4 border-t border-white/[0.12] space-y-3 bg-[#0B0B0E]">
            {profile?.role === 'admin' && (
              <Link
                to={mode === 'admin' ? '/dashboard' : '/admin'}
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium text-[#68EF3F] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] rounded-xl transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{mode === 'admin' ? 'Customer View' : 'Admin Console'}</span>
              </Link>
            )}
            <div className="px-1">
              <div className="text-xs font-semibold text-white truncate">
                {profile?.displayName || profile?.email}
              </div>
              <div className="text-xs text-white/50 truncate">{profile?.email}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-white/70 hover:text-[#FF77B4] hover:bg-white/[0.06] rounded-xl transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/75 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-64 max-w-full bg-[#070709] h-full flex flex-col border-r border-white/[0.12] z-10">
              <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.12]">
                <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-white">
                  <span className="grid size-7 place-items-center rounded-lg bg-[#68EF3F] text-[#0B0B0C]">
                    <QrCode className="size-4" aria-hidden="true" />
                  </span>
                  <span>FolioQR</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1 text-white/60 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{renderNavLinks('mobile')}</div>
              <div className="p-4 border-t border-white/[0.12]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-white/75 hover:bg-white/[0.06] hover:text-[#FF77B4] rounded-xl"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          <header className="h-16 bg-black/90 backdrop-blur-md border-b border-white/[0.12] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 text-white/70 hover:text-white rounded-lg hover:bg-white/[0.08]"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="text-sm font-medium text-white/75 truncate">{breadcrumb}</div>
            </div>

            {action && <div className="shrink-0">{action}</div>}
          </header>

          <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
        </div>
      </div>
    </LazyMotion>
  );
}
