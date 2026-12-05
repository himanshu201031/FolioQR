import { ArrowLeft, Play, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import type { AuthShowcaseMode } from '../../lib/oglet/content';
import type { LiveShowcaseState } from '../../lib/oglet/engine';
import { isAdminPath } from '../../lib/validation/auth';
import { OgletPhoneShowcase } from './OgletPhoneShowcase';

interface AuthLayoutProps {
  mode: AuthShowcaseMode;
  nextPath: string | null;
  liveState: LiveShowcaseState | null;
  demoForced: boolean;
  onToggleDemoMode: () => void;
  children: ReactNode;
}

export function AuthLayout({
  mode,
  nextPath,
  liveState,
  demoForced,
  onToggleDemoMode,
  children,
}: AuthLayoutProps) {
  const nextQuery = nextPath ? `?next=${encodeURIComponent(nextPath)}` : '';
  const hasUserInteraction = Boolean(liveState?.active) || demoForced;
  const allowSignup = !isAdminPath(nextPath);

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-white/[0.12] bg-[#070709]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-white font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0"
          >
            <svg
              viewBox="0 0 28 28"
              fill="none"
              aria-hidden="true"
              className="size-6 text-[#68EF3F]"
            >
              <rect
                x="2"
                y="2"
                width="9.5"
                height="9.5"
                rx="2"
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <rect x="5.2" y="5.2" width="3.1" height="3.1" rx="0.6" fill="currentColor" />
              <rect
                x="16.5"
                y="2"
                width="9.5"
                height="9.5"
                rx="2"
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <rect x="19.7" y="5.2" width="3.1" height="3.1" rx="0.6" fill="currentColor" />
              <rect
                x="2"
                y="16.5"
                width="9.5"
                height="9.5"
                rx="2"
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <rect x="5.2" y="19.7" width="3.1" height="3.1" rx="0.6" fill="currentColor" />
              <path
                d="M16.5 16.5h4.5v4.5h-4.5zM22.5 16.5H26v3.5h-3.5zM16.5 22.5H20V26h-3.5zM22 22h4v4h-4z"
                fill="currentColor"
              />
            </svg>
            <span>FolioQR</span>
          </Link>

          {/* Segmented Mode Switch */}
          {allowSignup && (
            <nav
              aria-label="Authentication mode"
              className="hidden sm:flex items-center gap-1 p-1 bg-[#141418] border border-white/[0.12] rounded-xl"
            >
              <Link
                href={`/login${nextQuery}`}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'signin'
                    ? 'bg-[#68EF3F] text-[#0B0B0C]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Sign In
              </Link>
              <Link
                href={`/signup${nextQuery}`}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  mode === 'signup'
                    ? 'bg-[#68EF3F] text-[#0B0B0C]'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                Sign Up
              </Link>
            </nav>
          )}

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/65 hover:text-[#68EF3F] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>
      </header>

      {/* Main Split Bento Container */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 lg:py-10">
        <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Real Working Auth Card */}
          <section className="lg:col-span-6 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 sm:p-9 flex flex-col justify-between">
            <div>
              {/* Mobile Segmented Switch */}
              {allowSignup && (
                <div className="sm:hidden flex items-center gap-1 p-1 bg-[#141418] border border-white/[0.12] rounded-xl mb-6">
                  <Link
                    href={`/login${nextQuery}`}
                    className={`flex-1 text-center py-2 text-xs font-semibold rounded-lg transition-colors ${
                      mode === 'signin'
                        ? 'bg-[#68EF3F] text-[#0B0B0C]'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    Sign In
                  </Link>
                  <Link
                    href={`/signup${nextQuery}`}
                    className={`flex-1 text-center py-2 text-xs font-semibold rounded-lg transition-colors ${
                      mode === 'signup'
                        ? 'bg-[#68EF3F] text-[#0B0B0C]'
                        : 'text-white/65 hover:text-white'
                    }`}
                  >
                    Sign Up
                  </Link>
                </div>
              )}

              {children}
            </div>

            <div className="mt-8 pt-5 border-t border-white/[0.1] flex flex-wrap items-center justify-between gap-2 text-xs text-white/45">
              <span>Isolated customer workspaces</span>
              <span aria-hidden="true">·</span>
              <span>HTTP 307 dynamic routing</span>
            </div>
          </section>

          {/* Right Column: Interactive Oglet Phone & Googly Crew Showcase */}
          <aside className="lg:col-span-6 bg-[#070709] border border-white/[0.12] rounded-3xl p-4 sm:p-6 flex flex-col justify-between min-h-[580px] lg:min-h-[680px]">
            <div className="flex items-center justify-between gap-3 px-1 pb-2">
              <div className="text-xs text-white/55">
                <span className="font-semibold text-white">Interactive preview</span>
                <span className="mx-2 text-white/25" aria-hidden="true">
                  ·
                </span>
                <span>
                  {liveState?.active && !demoForced
                    ? 'Following your input live'
                    : 'Animated 18s crew loop'}
                </span>
              </div>

              {hasUserInteraction && (
                <button
                  type="button"
                  onClick={onToggleDemoMode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl bg-white/[0.06] border border-white/[0.12] text-white/80 hover:border-[#68EF3F] hover:text-[#68EF3F] transition-colors whitespace-nowrap"
                >
                  {demoForced ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sync to my typing</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Play loop demo</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex-1 min-h-[500px] lg:min-h-[590px]">
              <OgletPhoneShowcase
                mode={mode}
                liveState={demoForced ? null : liveState}
              />
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
