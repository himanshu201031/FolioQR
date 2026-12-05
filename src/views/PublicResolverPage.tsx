'use client';

import { AlertCircle, CheckCircle2, ExternalLink, KeyRound, Loader2, Lock, Plus, QrCode, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../lib/api.ts';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_CATEGORY_LABELS,
  CATEGORY_LABELS,
  HUB_LINK_LABELS,
  HUB_LINK_TYPES,
  PLATFORM_LABELS,
  SOCIAL_PLATFORMS,
  validateDestinationUrl,
  validateHubLinkUrl,
  type BusinessCategorySlug,
  type HubLinkType,
  type QrCategory,
  type QrStatus,
  type SocialPlatform,
} from '../lib/validation/qr.ts';
import type { QrCodeDto } from '../types/domain.ts';
import { SmartHubPage } from './SmartHubPage.tsx';

interface PublicLookupResponse {
  found: boolean;
  publicCode: string;
  category?: QrCategory;
  platform?: SocialPlatform | null;
  status?: QrStatus;
  businessName?: string | null;
  destinationLabel?: string | null;
  hubMode?: boolean;
}

interface DraftHubLink {
  linkType: HubLinkType;
  label: string;
  destinationUrl: string;
}

export function PublicResolverPage() {
  const { code = '' } = useParams<{ code: string }>();
  const { profile } = useAuth();
  const [lookup, setLookup] = useState<PublicLookupResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [destinationUrl, setDestinationUrl] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [businessName, setBusinessName] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [activationCode, setActivationCode] = useState('');

  // Optional Smart Hub Activation Fields
  const [enableSmartHub, setEnableSmartHub] = useState(false);
  const [businessCategory, setBusinessCategory] = useState<BusinessCategorySlug>('cafe');
  const [branchName, setBranchName] = useState('');
  const [hubLinks, setHubLinks] = useState<DraftHubLink[]>([
    { linkType: 'google_review', label: 'Leave a Google Review', destinationUrl: '' },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [activatedQr, setActivatedQr] = useState<QrCodeDto | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<PublicLookupResponse>(`/api/public/qr/${encodeURIComponent(code)}`)
      .then((res) => {
        if (!active) return;
        setLookup(res);
        if (res.platform) setPlatform(res.platform);
        if (res.businessName) setBusinessName(res.businessName);
        if (res.destinationLabel) setDestinationLabel(res.destinationLabel);
        if (res.hubMode) setEnableSmartHub(true);

        // Trigger server-side 307 redirect only for single-URL non-hub active QRs
        if (res.found && res.status === 'active' && !res.hubMode) {
          window.location.replace(`/q/${encodeURIComponent(res.publicCode)}`);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'QR code not found.');
        setLookup({ found: false, publicCode: code.toUpperCase() });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [code]);

  const handleActivateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookup?.category) return;

    if (enableSmartHub) {
      const nonEmptyLinks = hubLinks.filter((l) => l.destinationUrl.trim().length > 0);
      if (nonEmptyLinks.length === 0) {
        setError('Add at least one Smart Hub destination URL or WhatsApp number.');
        return;
      }
      for (const link of nonEmptyLinks) {
        const check = validateHubLinkUrl(link.linkType, link.destinationUrl);
        if (!check.valid) {
          setError(`${link.label || HUB_LINK_LABELS[link.linkType]}: ${check.error}`);
          return;
        }
      }
    } else {
      const clientCheck = validateDestinationUrl(
        destinationUrl,
        lookup.category,
        lookup.category === 'social_media' ? platform : null
      );
      if (!clientCheck.valid) {
        setError(clientCheck.error ?? 'Please enter a valid HTTPS destination URL.');
        return;
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      const cleanedLinks = enableSmartHub
        ? hubLinks
            .filter((l) => l.destinationUrl.trim().length > 0)
            .map((l, idx) => ({
              linkType: l.linkType,
              label: l.label.trim() || HUB_LINK_LABELS[l.linkType],
              destinationUrl: l.destinationUrl.trim(),
              displayOrder: idx,
              isEnabled: true,
            }))
        : undefined;

      const res = await apiFetch<{ qrCode: QrCodeDto }>(
        `/api/public/qr/${encodeURIComponent(lookup.publicCode)}/activate`,
        {
          method: 'POST',
          body: JSON.stringify({
            destinationUrl: !enableSmartHub ? destinationUrl.trim() : undefined,
            platform: lookup.category === 'social_media' ? platform : null,
            businessName: businessName.trim() || null,
            destinationLabel: destinationLabel.trim() || null,
            activationCode: activationCode.trim() || undefined,
            businessCategory: enableSmartHub ? businessCategory : undefined,
            branchName: enableSmartHub ? branchName.trim() || null : undefined,
            hubLinks: cleanedLinks,
          }),
        }
      );
      setActivatedQr(res.qrCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate QR code.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Checking QR code…</span>
        </div>
      </div>
    );
  }

  if (!lookup?.found) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <QrCode className="w-10 h-10 text-white/45 mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white mt-4">QR code not found</h1>
          <p className="text-sm text-white/60 mt-2">
            The code <span className="font-mono text-[#68EF3F]">{code.toUpperCase()}</span> does not match any dynamic QR record on this platform.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl transition-colors"
          >
            Return to FolioQR
          </Link>
        </div>
      </div>
    );
  }

  if (
    lookup.status === 'disabled' ||
    lookup.status === 'archived' ||
    lookup.status === 'revoked' ||
    lookup.status === 'expired'
  ) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <AlertCircle className="w-10 h-10 text-[#FF77B4] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white mt-4">
            {lookup.status === 'revoked'
              ? 'This QR code has been revoked'
              : lookup.status === 'expired'
                ? 'This QR code has expired'
                : 'This QR code is currently unavailable'}
          </h1>
          <p className="text-sm text-white/60 mt-2">
            Please contact the business owner or platform administrator for assistance.
          </p>
        </div>
      </div>
    );
  }

  if (lookup.status === 'active' && lookup.hubMode && !activatedQr) {
    return <SmartHubPage codeOverride={lookup.publicCode} />;
  }

  if (lookup.status === 'active' && !activatedQr) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#68EF3F] mx-auto" />
          <h1 className="text-base font-semibold text-white mt-3">
            Opening destination…
          </h1>
        </div>
      </div>
    );
  }

  if (activatedQr) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-7">
          <div className="flex items-center gap-2.5 text-[#58B58C]">
            <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
            <h1 className="text-lg font-bold text-white">QR Code Activated</h1>
          </div>
          <p className="text-sm text-white/60 mt-2 leading-relaxed">
            Your permanent QR code <span className="font-mono text-[#68EF3F]">{activatedQr.publicCode}</span> is now live{activatedQr.hubMode ? ' as a Business Smart Hub' : ' and redirects scanners to your saved HTTPS destination'}.
          </p>

          <div className="mt-5 bg-[#141418] border border-white/[0.12] rounded-2xl p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-white/75">
              <Lock className="w-3.5 h-3.5 text-[#68EF3F]" aria-hidden="true" />
              <span>Destination locked. Contact the administrator for changes.</span>
            </div>
            <div className="text-xs font-mono text-white/90 break-all">
              {activatedQr.destinationUrl ?? `/q/${activatedQr.publicCode}`}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={`/q/${encodeURIComponent(activatedQr.publicCode)}`}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap transition-colors"
            >
              <span>{activatedQr.hubMode ? 'Open Smart Hub' : 'Test Live Redirect'}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            {profile && (
              <Link
                href={profile.role === 'admin' ? '/admin' : '/dashboard'}
                className="inline-flex items-center justify-center px-4 py-2.5 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl whitespace-nowrap transition-colors"
              >
                Dashboard
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Unconfigured: First-Time Setup & Activation Page
  const category = lookup.category ?? 'custom_url';

  return (
    <div className="min-h-screen bg-black text-white py-8 px-4 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.12]">
          <Link href="/" className="text-base font-bold tracking-tight text-white">
            FolioQR
          </Link>
          <div className="text-xs text-[#68EF3F] font-mono tabular-nums">
            {CATEGORY_LABELS[category]} · {lookup.publicCode}
          </div>
        </div>

        <div className="mt-5">
          <h1 className="text-xl font-bold text-white">
            Configure your {CATEGORY_LABELS[category]} QR
          </h1>
          <p className="text-sm text-white/60 mt-1.5 leading-relaxed">
            Bind a single redirect URL or launch a multi-link Smart Hub with Google Review AI drafting.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setEnableSmartHub(false)}
            className={`px-3 py-2.5 text-xs font-semibold rounded-xl border transition-colors ${
              !enableSmartHub
                ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C]'
                : 'bg-[#141418] border-white/[0.14] text-white/75'
            }`}
          >
            Single Redirect URL
          </button>
          <button
            type="button"
            onClick={() => setEnableSmartHub(true)}
            className={`px-3 py-2.5 text-xs font-semibold rounded-xl border transition-colors ${
              enableSmartHub
                ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C]'
                : 'bg-[#141418] border-white/[0.14] text-white/75'
            }`}
          >
            Business Smart Hub
          </button>
        </div>

        <form onSubmit={handleActivateSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          {!enableSmartHub && category === 'social_media' && (
            <div>
              <label htmlFor="act-platform" className="block text-xs font-medium text-white/75 mb-1.5">
                Social Platform
              </label>
              <select
                id="act-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="w-full px-3 py-2.5 text-sm border border-white/[0.16] rounded-xl bg-[#141418] text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              >
                {SOCIAL_PLATFORMS.map((p) => (
                  <option key={p} value={p} className="bg-[#141418] text-white">
                    {PLATFORM_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="act-business" className="block text-xs font-medium text-white/75 mb-1.5">
              {enableSmartHub
                ? 'Business Name'
                : category === 'social_media'
                  ? 'Account Display Name (optional)'
                  : 'Business / Brand Name (optional)'}
            </label>
            <input
              id="act-business"
              type="text"
              required={enableSmartHub}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g., Harbor Coffee Roasters"
              className="w-full px-3 py-2.5 text-sm border border-white/[0.16] rounded-xl bg-[#141418] text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
            />
          </div>

          {enableSmartHub ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="act-biz-cat" className="block text-xs font-medium text-white/75 mb-1.5">
                    Business Category
                  </label>
                  <select
                    id="act-biz-cat"
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value as BusinessCategorySlug)}
                    className="w-full px-3 py-2.5 text-sm border border-white/[0.16] rounded-xl bg-[#141418] text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  >
                    {BUSINESS_CATEGORIES.map((c) => (
                      <option key={c} value={c} className="bg-[#141418] text-white">
                        {BUSINESS_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="act-branch" className="block text-xs font-medium text-white/75 mb-1.5">
                    Branch / Location (optional)
                  </label>
                  <input
                    id="act-branch"
                    type="text"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder="e.g., Indiranagar"
                    className="w-full px-3 py-2.5 text-sm border border-white/[0.16] rounded-xl bg-[#141418] text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/75">Smart Hub Action Links</span>
                  {hubLinks.length < 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setHubLinks((prev) => [
                          ...prev,
                          { linkType: 'whatsapp', label: 'Chat on WhatsApp', destinationUrl: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#68EF3F] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Link</span>
                    </button>
                  )}
                </div>

                {hubLinks.map((link, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl bg-[#141418] border border-white/[0.12] space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <select
                        value={link.linkType}
                        onChange={(e) => {
                          const nextType = e.target.value as HubLinkType;
                          setHubLinks((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? { ...row, linkType: nextType, label: HUB_LINK_LABELS[nextType] }
                                : row
                            )
                          );
                        }}
                        className="px-2.5 py-2 text-xs bg-[#0D0D10] border border-white/[0.14] rounded-xl text-white"
                      >
                        {HUB_LINK_TYPES.map((t) => (
                          <option key={t} value={t} className="bg-[#0D0D10] text-white">
                            {HUB_LINK_LABELS[t]}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={link.label}
                        onChange={(e) =>
                          setHubLinks((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                          )
                        }
                        placeholder="Button label"
                        className="flex-1 px-2.5 py-2 text-xs bg-[#0D0D10] border border-white/[0.14] rounded-xl text-white"
                      />
                      {hubLinks.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setHubLinks((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove link"
                          className="p-1.5 text-white/45 hover:text-[#FF77B4]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={link.destinationUrl}
                      onChange={(e) =>
                        setHubLinks((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, destinationUrl: e.target.value } : row
                          )
                        )
                      }
                      placeholder={
                        link.linkType === 'whatsapp'
                          ? '919876543210 or https://wa.me/919876543210'
                          : link.linkType === 'google_review'
                            ? 'https://g.page/r/your-business/review'
                            : link.linkType === 'maps'
                              ? 'https://maps.app.goo.gl/...'
                              : link.linkType === 'booking'
                                ? 'https://... or tel:+919876543210'
                                : 'https://...'
                      }
                      className="w-full px-3 py-2 text-xs font-mono bg-[#0D0D10] border border-white/[0.14] rounded-xl text-white placeholder:text-white/35"
                    />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              {category === 'custom_url' && (
                <div>
                  <label htmlFor="act-label" className="block text-xs font-medium text-white/75 mb-1.5">
                    Link Title or Purpose (optional)
                  </label>
                  <input
                    id="act-label"
                    type="text"
                    value={destinationLabel}
                    onChange={(e) => setDestinationLabel(e.target.value)}
                    placeholder="e.g., Dinner Menu"
                    className="w-full px-3 py-2.5 text-sm border border-white/[0.16] rounded-xl bg-[#141418] text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="act-url" className="block text-xs font-medium text-white/75 mb-1.5">
                  {category === 'google_review'
                    ? 'Google Review URL (HTTPS)'
                    : category === 'social_media'
                      ? 'Profile or Channel URL (HTTPS)'
                      : 'Destination HTTPS URL'}
                </label>
                <input
                  id="act-url"
                  type="url"
                  required
                  value={destinationUrl}
                  onChange={(e) => setDestinationUrl(e.target.value)}
                  placeholder={
                    category === 'google_review'
                      ? 'https://g.page/r/your-business/review'
                      : category === 'social_media'
                        ? 'https://instagram.com/yourhandle'
                        : 'https://yourdomain.com/menu'
                  }
                  className="w-full px-3 py-2.5 text-sm font-mono border border-white/[0.16] rounded-xl bg-[#141418] text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                />
              </div>
            </>
          )}

          <div className="pt-3 border-t border-white/[0.12]">
            <label htmlFor="act-secret" className="block text-xs font-medium text-white/75 mb-1.5">
              One-Time Activation Code
            </label>
            <div className="relative">
              <KeyRound
                className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="act-secret"
                type="text"
                value={activationCode}
                onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                placeholder="ACT-XXXX-XXXX-XXXX"
                className="w-full pl-9 pr-3 py-2.5 text-sm font-mono uppercase border border-white/[0.16] rounded-xl bg-[#141418] text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              />
            </div>
            <p className="text-xs text-white/50 mt-1.5">
              {profile
                ? `Signed in as ${profile.email}. If this QR is assigned to your account, you may leave the activation code blank.`
                : 'Enter the single-use activation code provided with your QR product, or sign in if this code is assigned to your account.'}
            </p>
            {!profile && (
              <Link
                href={`/login?next=${encodeURIComponent(`/activate/${lookup.publicCode}`)}`}
                className="inline-block text-xs font-medium text-[#68EF3F] hover:underline mt-1"
              >
                Sign in with Google instead
              </Link>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{enableSmartHub ? 'Launch Business Smart Hub' : 'Save & Activate QR Code'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

