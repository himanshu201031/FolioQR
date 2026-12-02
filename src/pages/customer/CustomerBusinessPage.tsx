import {
  BarChart3,
  Building2,
  ExternalLink,
  Link2,
  Loader2,
  MousePointerClick,
  Save,
  Send,
  Sparkles,
  Tag,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BusinessLogoUploader } from '../../components/BusinessLogoUploader.tsx';
import { StatusText } from '../../components/StatusText.tsx';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_CATEGORY_LABELS,
  HUB_LINK_LABELS,
  REVIEW_LANGUAGES,
  REVIEW_LANGUAGE_LABELS,
  SMART_HUB_THEME_LABELS,
  SMART_HUB_THEME_PRESETS,
  validateBusinessLogoInput,
  type BusinessCategorySlug,
  type ReviewLanguage,
  type SmartHubThemePreset,
} from '../../lib/validation/qr.ts';
import type {
  BusinessDto,
  BusinessHubAnalyticsDto,
  BusinessLinkDto,
  BusinessUsageDto,
  CategoryCatalogDto,
  QrCodeDto,
} from '../../types/domain.ts';

interface BusinessProfileResponse {
  business: BusinessDto | null;
  links: BusinessLinkDto[];
  usage: BusinessUsageDto | null;
  qrCodes: QrCodeDto[];
  categories: CategoryCatalogDto[];
}

export function CustomerBusinessPage() {
  const [data, setData] = useState<BusinessProfileResponse | null>(null);
  const [hubAnalytics, setHubAnalytics] = useState<BusinessHubAnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [categorySlug, setCategorySlug] = useState<BusinessCategorySlug>('cafe');
  const [branchName, setBranchName] = useState('');
  const [publicAddress, setPublicAddress] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [description, setDescription] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [themePreset, setThemePreset] = useState<SmartHubThemePreset>('obsidian_neon');
  const [isPublished, setIsPublished] = useState(true);
  const [preferredLanguages, setPreferredLanguages] = useState<ReviewLanguage[]>(['en', 'hi', 'hinglish']);
  const [aiAssistantEnabled, setAiAssistantEnabled] = useState(true);

  // Link Change Request Form
  const [reqQrId, setReqQrId] = useState<number | ''>('');
  const [reqUrl, setReqUrl] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      apiFetch<BusinessProfileResponse>('/api/business/profile', { requireAuth: true }),
      apiFetch<BusinessHubAnalyticsDto>('/api/business/analytics', { requireAuth: true }).catch(
        () => null
      ),
    ])
      .then(([res, analRes]) => {
        setData(res);
        setHubAnalytics(analRes);
        if (res.business) {
          setName(res.business.name);
          setCategorySlug(res.business.categorySlug);
          setBranchName(res.business.branchName ?? '');
          setPublicAddress(res.business.publicAddress ?? '');
          setOpeningHours(res.business.openingHours ?? '');
          setContactPhone(res.business.contactPhone ?? '');
          setDescription(res.business.description ?? '');
          setLogoUrl(res.business.logoUrl ?? '');
          setThemePreset(res.business.themePreset ?? 'obsidian_neon');
          setIsPublished(res.business.isPublished ?? true);
          setPreferredLanguages(
            res.business.preferredLanguages?.length
              ? res.business.preferredLanguages
              : ['en', 'hi', 'hinglish']
          );
          setAiAssistantEnabled(res.business.aiAssistantEnabled);
        }
        if (res.qrCodes.length > 0 && reqQrId === '') {
          setReqQrId(res.qrCodes[0].id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load business profile.'))
      .finally(() => setLoading(false));
  }, [reqQrId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleLanguage = (lang: ReviewLanguage) => {
    setPreferredLanguages((prev) => {
      if (prev.includes(lang)) {
        if (prev.length === 1) return prev; // Keep at least one
        return prev.filter((l) => l !== lang);
      }
      return [...prev, lang];
    });
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const logoCheck = validateBusinessLogoInput(logoUrl);
    if (!logoCheck.valid) {
      setError(logoCheck.error ?? 'Invalid logo.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/business/profile', {
        method: 'PUT',
        requireAuth: true,
        body: JSON.stringify({
          name: name.trim(),
          categorySlug,
          branchName: branchName.trim() || null,
          publicAddress: publicAddress.trim() || null,
          openingHours: openingHours.trim() || null,
          contactPhone: contactPhone.trim() || null,
          description: description.trim() || null,
          logoUrl: logoCheck.normalizedUrl,
          themePreset,
          isPublished,
          preferredLanguages,
          aiAssistantEnabled,
        }),
      });
      setNotice('Business profile and Smart Hub preferences saved.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save business profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangeRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reqQrId) return;
    setSubmittingReq(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/business/change-requests', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          qrCodeId: Number(reqQrId),
          requestedUrl: reqUrl.trim(),
          reason: reqReason.trim(),
        }),
      });
      setReqUrl('');
      setReqReason('');
      setNotice('Destination change request submitted for Super Admin review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit change request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const activeCategory = data?.categories.find((c) => c.slug === categorySlug) ?? null;
  const usagePct =
    data?.usage && data.usage.limit > 0
      ? Math.min(100, Math.round((data.usage.used / data.usage.limit) * 100))
      : 0;

  return (
    <WorkspaceShell mode="customer" breadcrumb="Dashboard / Smart Hub & Business">
      {loading ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading business workspace…</span>
        </div>
      ) : (
        <div className="space-y-6">
          {error && (
            <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-3">
              {error}
            </div>
          )}
          {notice && (
            <div className="text-sm text-[#58B58C] bg-[#0F241B] border border-[#58B58C]/35 rounded-2xl px-4 py-3">
              {notice}
            </div>
          )}

          {/* Top Stats & Quota Row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="text-xs font-medium text-white/55">Business Category</div>
              <div className="text-xl font-bold text-white mt-1.5">
                {BUSINESS_CATEGORY_LABELS[categorySlug]}
              </div>
              <div className="text-xs text-[#68EF3F] mt-1 font-mono">
                {activeCategory?.tags.length ?? 0} active review tags
              </div>
            </div>

            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="flex items-center justify-between text-xs font-medium text-white/55">
                <span>Monthly AI Quota</span>
                <span className="font-mono">{data?.usage?.periodKey ?? 'Current'}</span>
              </div>
              <div className="text-xl font-bold font-mono text-white mt-1.5 tabular-nums">
                {data?.usage ? `${data.usage.used} / ${data.usage.limit}` : '0 / 250'}
              </div>
              <div className="mt-2.5 h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div className="h-full bg-[#68EF3F]" style={{ width: `${usagePct}%` }} />
              </div>
            </div>

            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-white/55">
                <BarChart3 className="w-3.5 h-3.5 text-[#68EF3F]" />
                <span>Smart Hub Visits</span>
              </div>
              <div className="text-xl font-bold font-mono text-white mt-1.5 tabular-nums">
                {hubAnalytics?.totalVisitsAllTime ?? 0}
              </div>
              <div className="text-xs text-white/50 mt-1">
                {hubAnalytics?.totalVisitsInWindow ?? 0} in last 14 days
              </div>
            </div>

            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-white/55">
                <MousePointerClick className="w-3.5 h-3.5 text-[#A9B2FF]" />
                <span>Button Clicks</span>
              </div>
              <div className="text-xl font-bold font-mono text-white mt-1.5 tabular-nums">
                {hubAnalytics?.totalClicksAllTime ?? 0}
              </div>
              <div className="text-xs text-white/50 mt-1">
                {data?.links.filter((l) => l.isEnabled).length ?? 0} active links ·{' '}
                {hubAnalytics?.totalClicksInWindow ?? 0} recent
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Business Profile & AI Settings */}
            <section className="lg:col-span-7 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-white/[0.10]">
                <Building2 className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                <h1 className="text-base font-semibold text-white">
                  Business Profile &amp; AI Review Settings
                </h1>
              </div>

              <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="biz-name" className="block text-xs font-medium text-white/75 mb-1.5">
                      Business Name
                    </label>
                    <input
                      id="biz-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Harbor Coffee Roasters"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                  <div>
                    <label htmlFor="biz-cat" className="block text-xs font-medium text-white/75 mb-1.5">
                      Verified Category
                    </label>
                    <select
                      id="biz-cat"
                      value={categorySlug}
                      onChange={(e) => setCategorySlug(e.target.value as BusinessCategorySlug)}
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    >
                      {BUSINESS_CATEGORIES.map((slug) => (
                        <option key={slug} value={slug} className="bg-[#141418] text-white">
                          {BUSINESS_CATEGORY_LABELS[slug]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <BusinessLogoUploader value={logoUrl} onChange={setLogoUrl} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="biz-branch" className="block text-xs font-medium text-white/75 mb-1.5">
                      Branch / Neighborhood (optional)
                    </label>
                    <input
                      id="biz-branch"
                      type="text"
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      placeholder="e.g., Indiranagar"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                  <div>
                    <label htmlFor="biz-phone" className="block text-xs font-medium text-white/75 mb-1.5">
                      Public Contact Phone (optional)
                    </label>
                    <input
                      id="biz-phone"
                      type="text"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="biz-address" className="block text-xs font-medium text-white/75 mb-1.5">
                      Public Address (optional)
                    </label>
                    <input
                      id="biz-address"
                      type="text"
                      value={publicAddress}
                      onChange={(e) => setPublicAddress(e.target.value)}
                      placeholder="100 Feet Rd, Bengaluru"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                  <div>
                    <label htmlFor="biz-hours" className="block text-xs font-medium text-white/75 mb-1.5">
                      Opening Hours (optional)
                    </label>
                    <input
                      id="biz-hours"
                      type="text"
                      value={openingHours}
                      onChange={(e) => setOpeningHours(e.target.value)}
                      placeholder="Mon–Sun · 8 AM – 10 PM"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="biz-theme" className="block text-xs font-medium text-white/75 mb-1.5">
                    Smart Hub Theme Preset
                  </label>
                  <select
                    id="biz-theme"
                    value={themePreset}
                    onChange={(e) => setThemePreset(e.target.value as SmartHubThemePreset)}
                    className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  >
                    {SMART_HUB_THEME_PRESETS.map((p) => (
                      <option key={p} value={p} className="bg-[#141418] text-white">
                        {SMART_HUB_THEME_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="biz-desc" className="block text-xs font-medium text-white/75 mb-1.5">
                    Smart Hub Tagline (optional)
                  </label>
                  <textarea
                    id="biz-desc"
                    rows={2}
                    maxLength={320}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Specialty coffee & fresh sourdough daily"
                    className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-white/75 mb-2">
                    Supported AI Review Languages
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {REVIEW_LANGUAGES.map((lang) => {
                      const active = preferredLanguages.includes(lang);
                      return (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => toggleLanguage(lang)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors ${
                            active
                              ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C] font-semibold'
                              : 'bg-[#141418] border-white/[0.14] text-white/75 hover:bg-white/[0.08]'
                          }`}
                        >
                          {REVIEW_LANGUAGE_LABELS[lang]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#141418] border border-white/[0.12] cursor-pointer">
                  <span className="text-xs">
                    <span className="font-semibold text-white block">Public Smart Hub Visibility</span>
                    <span className="text-white/55">
                      Allow customers scanning your QR codes to view your Smart Hub
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="rounded border-white/30 bg-black text-[#68EF3F] focus:ring-[#68EF3F]"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#141418] border border-white/[0.12] cursor-pointer">
                  <span className="flex items-center gap-2.5 text-xs">
                    <Sparkles className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                    <span>
                      <span className="font-semibold text-white block">AI Review Assistant</span>
                      <span className="text-white/55">
                        Offer optional AI drafting alongside direct Google reviews
                      </span>
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={aiAssistantEnabled}
                    onChange={(e) => setAiAssistantEnabled(e.target.checked)}
                    className="rounded border-white/30 bg-black text-[#68EF3F] focus:ring-[#68EF3F]"
                  />
                </label>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>Save Business Profile</span>
                </button>
              </form>
            </section>

            {/* Saved Smart Hub Links & Tag Preview */}
            <div className="lg:col-span-5 space-y-6">
              <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
                <div className="flex items-center gap-2 pb-3 border-b border-white/[0.10]">
                  <Link2 className="w-4 h-4 text-[#A9B2FF]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-white">Published Smart Hub Links</h2>
                </div>
                {!data?.links.length ? (
                  <p className="text-xs text-white/55 mt-3">
                    No Smart Hub links are published yet. Activate a QR code in Smart Hub mode or ask your administrator to configure your link stack.
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {data.links.map((link) => (
                      <div
                        key={link.id}
                        className="p-3 rounded-2xl bg-[#141418] border border-white/[0.10] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {link.label}{' '}
                            <span className="text-[11px] font-normal text-white/50">
                              ({HUB_LINK_LABELS[link.linkType]})
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-white/55 truncate mt-0.5">
                            {link.destinationUrl}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                            link.isEnabled
                              ? 'bg-[#0F241B] text-[#58B58C]'
                              : 'bg-white/[0.08] text-white/50'
                          }`}
                        >
                          {link.isEnabled ? 'On' : 'Off'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
                <div className="flex items-center gap-2 pb-3 border-b border-white/[0.10]">
                  <Tag className="w-4 h-4 text-[#FFB37A]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-white">
                    Category Experience Tags ({BUSINESS_CATEGORY_LABELS[categorySlug]})
                  </h2>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {activeCategory?.tags.map((t) => (
                    <span
                      key={t.id}
                      className="px-2.5 py-1 rounded-lg bg-[#141418] border border-white/[0.12] text-[11px] text-white/80"
                    >
                      {t.label}
                    </span>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* Assigned QR Codes + Request Destination Change */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
              <div className="px-6 py-4 border-b border-white/[0.10]">
                <h2 className="text-sm font-semibold text-white">Your Business QR Codes</h2>
              </div>
              {!data?.qrCodes.length ? (
                <div className="p-6 text-xs text-white/55">No QR codes assigned yet.</div>
              ) : (
                <div className="divide-y divide-white/[0.08]">
                  {data.qrCodes.map((qr) => (
                    <div key={qr.id} className="px-6 py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold text-white">{qr.publicCode}</span>
                          <StatusText status={qr.status} />
                          {qr.hubMode && (
                            <span className="px-2 py-0.5 text-[10px] font-mono rounded-md bg-[#0B1A09] text-[#68EF3F] border border-[#68EF3F]/30">
                              Smart Hub
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-white/50 truncate mt-1">
                          {qr.destinationUrl ?? `/q/${qr.publicCode}`}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          to={`/review/${encodeURIComponent(qr.publicCode)}`}
                          target="_blank"
                          className="text-xs text-[#68EF3F] hover:underline"
                        >
                          Review Page
                        </Link>
                        <a
                          href={`/q/${encodeURIComponent(qr.publicCode)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-white/50 hover:text-white"
                          aria-label="Open QR link"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
              <div className="flex items-center gap-2 pb-3 border-b border-white/[0.10]">
                <Send className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-white">Request Destination Change</h2>
              </div>
              <form onSubmit={handleChangeRequestSubmit} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="cr-qr" className="block text-xs font-medium text-white/75 mb-1">
                    QR Code
                  </label>
                  <select
                    id="cr-qr"
                    value={reqQrId}
                    onChange={(e) => setReqQrId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                  >
                    {data?.qrCodes.map((qr) => (
                      <option key={qr.id} value={qr.id} className="bg-[#141418] text-white">
                        {qr.publicCode} {qr.businessName ? `(${qr.businessName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cr-url" className="block text-xs font-medium text-white/75 mb-1">
                    Requested New HTTPS URL
                  </label>
                  <input
                    id="cr-url"
                    type="url"
                    required
                    value={reqUrl}
                    onChange={(e) => setReqUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-xs font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                  />
                </div>
                <div>
                  <label htmlFor="cr-reason" className="block text-xs font-medium text-white/75 mb-1">
                    Reason for Admin Review
                  </label>
                  <input
                    id="cr-reason"
                    type="text"
                    required
                    minLength={5}
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                    placeholder="e.g., Updated Google Business profile link"
                    className="w-full px-3 py-2 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingReq || !reqQrId}
                  className="w-full px-4 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                >
                  {submittingReq ? 'Submitting…' : 'Submit Change Request'}
                </button>
              </form>
            </section>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
