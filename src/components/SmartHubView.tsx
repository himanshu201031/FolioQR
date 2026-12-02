import {
  AlertCircle,
  BookOpen,
  Calendar,
  Clock,
  ExternalLink,
  Eye,
  Globe,
  Instagram,
  Link2,
  Linkedin,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  QrCode,
  Share2,
  Star,
  Youtube,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HubLinkType, SmartHubThemePreset } from '../lib/validation/qr.ts';
import type { PublicSmartHubDto } from '../types/domain.ts';

interface ThemeTokens {
  pageBg: string;
  pageText: string;
  cardBg: string;
  cardBorder: string;
  subCardBg: string;
  badgeBg: string;
  badgeText: string;
  mutedText: string;
  primaryBtnBg: string;
  primaryBtnHover: string;
  primaryBtnText: string;
  linkBtnBg: string;
  linkBtnHover: string;
  linkBtnBorder: string;
  linkBtnText: string;
  focusRing: string;
}

const THEME_MAP: Record<SmartHubThemePreset, ThemeTokens> = {
  obsidian_neon: {
    pageBg: 'bg-black',
    pageText: 'text-white',
    cardBg: 'bg-[#0D0D10]',
    cardBorder: 'border-white/[0.12]',
    subCardBg: 'bg-[#141418]',
    badgeBg: 'bg-[#141418] border-white/[0.12]',
    badgeText: 'text-[#68EF3F]',
    mutedText: 'text-white/65',
    primaryBtnBg: 'bg-[#68EF3F]',
    primaryBtnHover: 'hover:bg-[#56DC2E]',
    primaryBtnText: 'text-[#0B0B0C]',
    linkBtnBg: 'bg-[#0D0D10]',
    linkBtnHover: 'hover:bg-[#141418]',
    linkBtnBorder: 'border-white/[0.14]',
    linkBtnText: 'text-white',
    focusRing: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#68EF3F] focus-visible:ring-offset-2 focus-visible:ring-offset-black',
  },
  crisp_light: {
    pageBg: 'bg-[#F5F6F8]',
    pageText: 'text-[#111318]',
    cardBg: 'bg-white',
    cardBorder: 'border-[#E2E5EB]',
    subCardBg: 'bg-[#F0F2F5]',
    badgeBg: 'bg-[#EEF2F6] border-[#DCE2EA]',
    badgeText: 'text-[#0F5132]',
    mutedText: 'text-[#4B5563]',
    primaryBtnBg: 'bg-[#111318]',
    primaryBtnHover: 'hover:bg-[#232730]',
    primaryBtnText: 'text-white',
    linkBtnBg: 'bg-white',
    linkBtnHover: 'hover:bg-[#F3F4F6]',
    linkBtnBorder: 'border-[#D8DEE6]',
    linkBtnText: 'text-[#111318]',
    focusRing: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5132] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F5F6F8]',
  },
  warm_espresso: {
    pageBg: 'bg-[#161210]',
    pageText: 'text-[#FAF5EE]',
    cardBg: 'bg-[#211B18]',
    cardBorder: 'border-[#3B302A]',
    subCardBg: 'bg-[#2B231F]',
    badgeBg: 'bg-[#2B231F] border-[#473932]',
    badgeText: 'text-[#F5B041]',
    mutedText: 'text-[#D6C7B8]',
    primaryBtnBg: 'bg-[#F5B041]',
    primaryBtnHover: 'hover:bg-[#E5A030]',
    primaryBtnText: 'text-[#1A130E]',
    linkBtnBg: 'bg-[#211B18]',
    linkBtnHover: 'hover:bg-[#2B231F]',
    linkBtnBorder: 'border-[#3E322C]',
    linkBtnText: 'text-[#FAF5EE]',
    focusRing: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B041] focus-visible:ring-offset-2 focus-visible:ring-offset-[#161210]',
  },
  emerald_slate: {
    pageBg: 'bg-[#0B1412]',
    pageText: 'text-[#F2F7F5]',
    cardBg: 'bg-[#111E1B]',
    cardBorder: 'border-[#213832]',
    subCardBg: 'bg-[#172723]',
    badgeBg: 'bg-[#172723] border-[#26423B]',
    badgeText: 'text-[#4ADE80]',
    mutedText: 'text-[#A7C4BA]',
    primaryBtnBg: 'bg-[#34D399]',
    primaryBtnHover: 'hover:bg-[#26BD86]',
    primaryBtnText: 'text-[#062118]',
    linkBtnBg: 'bg-[#111E1B]',
    linkBtnHover: 'hover:bg-[#172723]',
    linkBtnBorder: 'border-[#243E37]',
    linkBtnText: 'text-[#F2F7F5]',
    focusRing: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1412]',
  },
};

export function HubLinkTypeIcon({
  linkType,
  isLight = false,
}: {
  linkType: HubLinkType;
  isLight?: boolean;
}) {
  switch (linkType) {
    case 'google_review':
      return <Star className="w-5 h-5" aria-hidden="true" />;
    case 'whatsapp':
      return <MessageCircle className={`w-5 h-5 ${isLight ? 'text-[#15803D]' : 'text-[#68EF3F]'}`} aria-hidden="true" />;
    case 'instagram':
      return <Instagram className={`w-5 h-5 ${isLight ? 'text-[#BE185D]' : 'text-[#FF77B4]'}`} aria-hidden="true" />;
    case 'facebook':
      return <Share2 className={`w-5 h-5 ${isLight ? 'text-[#1D4ED8]' : 'text-[#93C5FD]'}`} aria-hidden="true" />;
    case 'menu':
      return <BookOpen className={`w-5 h-5 ${isLight ? 'text-[#B45309]' : 'text-[#FFB37A]'}`} aria-hidden="true" />;
    case 'booking':
      return <Calendar className={`w-5 h-5 ${isLight ? 'text-[#0F766E]' : 'text-[#5EEAD4]'}`} aria-hidden="true" />;
    case 'maps':
      return <Navigation className={`w-5 h-5 ${isLight ? 'text-[#15803D]' : 'text-[#68EF3F]'}`} aria-hidden="true" />;
    case 'youtube':
      return <Youtube className={`w-5 h-5 ${isLight ? 'text-[#DC2626]' : 'text-[#FCA5A5]'}`} aria-hidden="true" />;
    case 'linkedin':
      return <Linkedin className={`w-5 h-5 ${isLight ? 'text-[#1D4ED8]' : 'text-[#93C5FD]'}`} aria-hidden="true" />;
    case 'website':
      return <Globe className={`w-5 h-5 ${isLight ? 'text-[#4338CA]' : 'text-[#A9B2FF]'}`} aria-hidden="true" />;
    case 'custom':
    default:
      return <Link2 className={`w-5 h-5 ${isLight ? 'text-[#374151]' : 'text-[#A9B2FF]'}`} aria-hidden="true" />;
  }
}

function trackLinkClick(publicCode: string, linkId: number, isPreview?: boolean) {
  if (isPreview || !publicCode || publicCode === 'PREVIEW01') return;
  const url = `/api/public/business/${encodeURIComponent(publicCode)}/click`;
  const payload = JSON.stringify({ linkId });
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon(url, blob);
      return;
    }
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Click tracking must never block navigation
  }
}

export function SmartHubView({
  hub,
  embeddedPreview = false,
}: {
  hub: PublicSmartHubDto;
  embeddedPreview?: boolean;
}) {
  if (!hub.found || (!hub.isPreview && hub.status !== 'active') || !hub.business) {
    return (
      <div
        className={`${embeddedPreview ? 'py-10 rounded-3xl' : 'min-h-screen'} bg-black text-white flex items-center justify-center p-4`}
      >
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <AlertCircle className="w-10 h-10 text-[#FF77B4] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white mt-4">
            {hub.status === 'unpublished'
              ? 'Smart Hub Temporarily Unpublished'
              : hub.status === 'revoked'
                ? 'QR Code Revoked'
                : hub.status === 'disabled'
                  ? 'QR Code Disabled'
                  : hub.status === 'unclaimed' || hub.status === 'unconfigured'
                    ? 'QR Code Not Activated Yet'
                    : hub.found
                      ? 'Smart Hub Unavailable'
                      : 'QR Code Not Found'}
          </h1>
          <p className="text-sm text-white/65 mt-2 leading-relaxed">
            {hub.status === 'unpublished'
              ? 'This business page is currently being updated by the administrator.'
              : hub.status === 'unclaimed' || hub.status === 'unconfigured'
                ? 'This QR code has not been assigned and activated yet.'
                : 'This QR code is currently inactive or unavailable.'}
          </p>
          {!embeddedPreview && (
            <Link
              to="/"
              className="mt-6 inline-flex items-center justify-center px-5 py-3 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl transition-colors motion-reduce:transition-none"
            >
              Back to FolioQR
            </Link>
          )}
        </div>
      </div>
    );
  }

  const { business, links, googleReviewUrl, isPreview } = hub;
  const themeKey: SmartHubThemePreset = business.themePreset ?? 'obsidian_neon';
  const theme = THEME_MAP[themeKey] ?? THEME_MAP.obsidian_neon;
  const isLight = themeKey === 'crisp_light';

  const visibleLinks = links.filter((l) => l.isEnabled !== false);
  const hasExplicitReviewLink = visibleLinks.some((l) => l.linkType === 'google_review');
  const initials = business.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const hasContactDetails = Boolean(
    business.publicAddress || business.openingHours || business.contactPhone
  );

  return (
    <div
      className={`${embeddedPreview ? 'rounded-3xl border border-white/[0.12] py-6 px-4' : 'min-h-screen px-4 py-8'} ${theme.pageBg} ${theme.pageText} flex flex-col items-center justify-center`}
    >
      <div className="w-full max-w-xl space-y-4">
        {isPreview && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#141418] border border-[#68EF3F]/40 text-xs text-white"
          >
            <span className="inline-flex items-center gap-2 font-medium">
              <Eye className="w-3.5 h-3.5 text-[#68EF3F]" aria-hidden="true" />
              <span>Admin Preview Mode</span>
            </span>
            <span
              className={`font-mono font-semibold ${
                business.isPublished === false ? 'text-[#FF77B4]' : 'text-[#68EF3F]'
              }`}
            >
              {business.isPublished === false ? 'Draft (Hidden from Public)' : 'Published'}
            </span>
          </div>
        )}

        {/* Business Profile Header */}
        <header className={`${theme.cardBg} border ${theme.cardBorder} rounded-3xl p-6 text-center`}>
          <div
            className={`mx-auto w-20 h-20 rounded-2xl ${theme.subCardBg} border ${theme.cardBorder} flex items-center justify-center overflow-hidden`}
          >
            {business.logoUrl ? (
              <img
                src={business.logoUrl}
                alt={`${business.name} logo`}
                width={80}
                height={80}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className={`text-xl font-bold font-mono ${theme.badgeText}`}>
                {initials || 'QR'}
              </span>
            )}
          </div>

          <div
            className={`mt-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-md border ${theme.badgeBg} text-xs font-medium ${theme.badgeText}`}
          >
            <span>{business.categoryName}</span>
            {business.branchName && (
              <>
                <span aria-hidden="true">·</span>
                <span className={`${theme.pageText} inline-flex items-center gap-1`}>
                  <MapPin className="w-3 h-3" aria-hidden="true" />
                  <span>{business.branchName}</span>
                </span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-3">{business.name}</h1>

          {business.description && (
            <p className={`text-sm ${theme.mutedText} mt-2 leading-relaxed max-w-md mx-auto`}>
              {business.description}
            </p>
          )}

          {hasContactDetails && (
            <div
              className={`mt-4 pt-4 border-t ${theme.cardBorder} flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs ${theme.mutedText}`}
            >
              {business.publicAddress && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{business.publicAddress}</span>
                </span>
              )}
              {business.openingHours && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{business.openingHours}</span>
                </span>
              )}
              {business.contactPhone && (
                <a
                  href={`tel:${business.contactPhone.replace(/[^\d+]/g, '')}`}
                  className={`inline-flex items-center gap-1.5 underline-offset-2 hover:underline ${theme.focusRing} rounded`}
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{business.contactPhone}</span>
                </a>
              )}
            </div>
          )}
        </header>

        {/* Destination Buttons */}
        <main className="grid grid-cols-1 sm:grid-cols-2 gap-3" aria-label="Business links">
          {!hasExplicitReviewLink && googleReviewUrl && (
            <Link
              to={`/review/${encodeURIComponent(hub.publicCode)}`}
              className={`sm:col-span-2 flex items-center justify-between gap-3 w-full min-h-[60px] px-5 py-3.5 rounded-2xl ${theme.primaryBtnBg} ${theme.primaryBtnHover} ${theme.primaryBtnText} ${theme.focusRing} font-semibold transition-colors motion-reduce:transition-none`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Star className="w-5 h-5 shrink-0 fill-current" aria-hidden="true" />
                <span className="text-left min-w-0">
                  <span className="block text-sm font-bold truncate">Leave a Google Review</span>
                  <span className="block text-xs opacity-80 font-medium truncate">
                    Write directly or get AI drafting help
                  </span>
                </span>
              </span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          )}

          {visibleLinks.map((link) => {
            const isPrimaryReview = link.linkType === 'google_review';
            const isOddSingleLast = !isPrimaryReview && visibleLinks.length === 1;

            if (isPrimaryReview) {
              if (isPreview && hub.publicCode === 'PREVIEW01') {
                return (
                  <a
                    key={link.id}
                    href={link.destinationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`sm:col-span-2 flex items-center justify-between gap-3 w-full min-h-[60px] px-5 py-3.5 rounded-2xl ${theme.primaryBtnBg} ${theme.primaryBtnHover} ${theme.primaryBtnText} ${theme.focusRing} font-semibold transition-colors motion-reduce:transition-none`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Star className="w-5 h-5 shrink-0 fill-current" aria-hidden="true" />
                      <span className="text-left min-w-0">
                        <span className="block text-sm font-bold truncate">{link.label}</span>
                        <span className="block text-xs opacity-80 font-medium truncate">
                          {link.description || 'Write your own or draft with AI'}
                        </span>
                      </span>
                    </span>
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </a>
                );
              }

              return (
                <Link
                  key={link.id}
                  to={`/review/${encodeURIComponent(hub.publicCode)}`}
                  onClick={() => trackLinkClick(hub.publicCode, link.id, isPreview)}
                  className={`sm:col-span-2 flex items-center justify-between gap-3 w-full min-h-[60px] px-5 py-3.5 rounded-2xl ${theme.primaryBtnBg} ${theme.primaryBtnHover} ${theme.primaryBtnText} ${theme.focusRing} font-semibold transition-colors motion-reduce:transition-none`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Star className="w-5 h-5 shrink-0 fill-current" aria-hidden="true" />
                    <span className="text-left min-w-0">
                      <span className="block text-sm font-bold truncate">{link.label}</span>
                      <span className="block text-xs opacity-80 font-medium truncate">
                        {link.description || 'Write your own or draft with AI'}
                      </span>
                    </span>
                  </span>
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
              );
            }

            const isTelLink = link.destinationUrl.startsWith('tel:');
            return (
              <a
                key={link.id}
                href={link.destinationUrl}
                target={isTelLink ? undefined : '_blank'}
                rel={isTelLink ? undefined : 'noopener noreferrer'}
                onClick={() => trackLinkClick(hub.publicCode, link.id, isPreview)}
                className={`${isOddSingleLast ? 'sm:col-span-2' : ''} flex items-center justify-between gap-3 w-full min-h-[56px] px-4 py-3.5 rounded-2xl ${theme.linkBtnBg} ${theme.linkBtnHover} border ${theme.linkBtnBorder} ${theme.linkBtnText} ${theme.focusRing} transition-colors motion-reduce:transition-none`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-xl ${theme.subCardBg}`}
                  >
                    <HubLinkTypeIcon linkType={link.linkType} isLight={isLight} />
                  </span>
                  <span className="text-left min-w-0">
                    <span className="block text-sm font-semibold truncate">{link.label}</span>
                    {link.description && (
                      <span className={`block text-xs ${theme.mutedText} truncate`}>
                        {link.description}
                      </span>
                    )}
                  </span>
                </span>
                <ExternalLink
                  className={`w-4 h-4 shrink-0 ${theme.mutedText}`}
                  aria-hidden="true"
                />
              </a>
            );
          })}

          {visibleLinks.length === 0 && !googleReviewUrl && (
            <div
              className={`sm:col-span-2 ${theme.cardBg} border ${theme.cardBorder} rounded-2xl p-6 text-center text-sm ${theme.mutedText}`}
            >
              No destination buttons are currently active for this business. Check back soon.
            </div>
          )}
        </main>

        <footer className="pt-2 text-center">
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 text-[11px] font-mono ${theme.mutedText} hover:opacity-100 opacity-75 ${theme.focusRing} rounded px-2 py-1`}
          >
            <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Powered by FolioQR · {hub.publicCode}</span>
          </Link>
        </footer>
      </div>
    </div>
  );
}
