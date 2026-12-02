import {
  ArrowDown,
  ArrowUp,
  Building2,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  QrCode,
  Save,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { prefetchRoute } from '../../lib/routePrefetch.ts';
import { apiFetch } from '../../lib/api.ts';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_CATEGORY_LABELS,
  HUB_LINK_LABELS,
  HUB_LINK_TYPES,
  REVIEW_LANGUAGES,
  REVIEW_LANGUAGE_LABELS,
  type BusinessCategorySlug,
  type HubLinkType,
  type ReviewLanguage,
} from '../../lib/validation/qr.ts';
import type {
  BusinessDto,
  BusinessLinkDto,
  BusinessUsageDto,
  QrCodeDto,
  UserProfileDto,
} from '../../types/domain.ts';

interface AdminBusinessItem extends BusinessDto {
  links: BusinessLinkDto[];
  qrCodes: Array<{ id: number; businessId: number | null; publicCode: string; status: string; hubMode: boolean }>;
  usage: BusinessUsageDto;
}

interface EditableLink {
  linkType: HubLinkType;
  label: string;
  destinationUrl: string;
  isEnabled: boolean;
}

export function AdminBusinessesPage() {
  const [businesses, setBusinesses] = useState<AdminBusinessItem[]>([]);
  const [users, setUsers] = useState<UserProfileDto[]>([]);
  const [allQrs, setAllQrs] = useState<QrCodeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | 'new'>('new');
  const [name, setName] = useState('');
  const [categorySlug, setCategorySlug] = useState<BusinessCategorySlug>('cafe');
  const [branchName, setBranchName] = useState('');
  const [description, setDescription] = useState('');
  const [ownerUid, setOwnerUid] = useState('');
  const [monthlyAiQuota, setMonthlyAiQuota] = useState(250);
  const [aiAssistantEnabled, setAiAssistantEnabled] = useState(true);
  const [preferredLanguages, setPreferredLanguages] = useState<ReviewLanguage[]>(['en', 'hi', 'hinglish']);
  const [savingBiz, setSavingBiz] = useState(false);

  const [links, setLinks] = useState<EditableLink[]>([]);
  const [savingLinks, setSavingLinks] = useState(false);

  const [qrToLinkId, setQrToLinkId] = useState<number | ''>('');
  const [linkingQr, setLinkingQr] = useState(false);

  const populateForm = useCallback((biz: AdminBusinessItem | null) => {
    if (!biz) {
      setSelectedId('new');
      setName('');
      setCategorySlug('cafe');
      setBranchName('');
      setDescription('');
      setOwnerUid('');
      setMonthlyAiQuota(250);
      setAiAssistantEnabled(true);
      setPreferredLanguages(['en', 'hi', 'hinglish']);
      setLinks([
        {
          linkType: 'google_review',
          label: 'Leave a Google Review',
          destinationUrl: '',
          isEnabled: true,
        },
      ]);
      return;
    }
    setSelectedId(biz.id);
    setName(biz.name);
    setCategorySlug(biz.categorySlug);
    setBranchName(biz.branchName ?? '');
    setDescription(biz.description ?? '');
    setOwnerUid(biz.ownerUid);
    setMonthlyAiQuota(biz.monthlyAiQuota);
    setAiAssistantEnabled(biz.aiAssistantEnabled);
    setPreferredLanguages(
      biz.preferredLanguages?.length ? biz.preferredLanguages : ['en', 'hi', 'hinglish']
    );
    setLinks(
      biz.links.map((l) => ({
        linkType: l.linkType,
        label: l.label,
        destinationUrl: l.destinationUrl,
        isEnabled: l.isEnabled,
      }))
    );
  }, []);

  const loadAll = useCallback(
    (keepId?: number) => {
      setLoading(true);
      setError(null);
      Promise.all([
        apiFetch<{ businesses: AdminBusinessItem[] }>('/api/admin/businesses', { requireAuth: true }),
        apiFetch<{ users: UserProfileDto[] }>('/api/admin/users', { requireAuth: true }),
        apiFetch<{ qrCodes: QrCodeDto[] }>('/api/qr-codes', { requireAuth: true }),
      ])
        .then(([bizRes, usersRes, qrRes]) => {
          setBusinesses(bizRes.businesses);
          setUsers(usersRes.users);
          setAllQrs(qrRes.qrCodes);
          const target =
            keepId !== undefined
              ? bizRes.businesses.find((b) => b.id === keepId)
              : bizRes.businesses[0];
          if (target) populateForm(target);
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load businesses.'))
        .finally(() => setLoading(false));
    },
    [populateForm]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveBusiness = async (e: FormEvent) => {
    e.preventDefault();
    setSavingBiz(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: name.trim(),
        categorySlug,
        branchName: branchName.trim() || null,
        description: description.trim() || null,
        ownerUid: ownerUid || undefined,
        monthlyAiQuota: Number(monthlyAiQuota) || 250,
        aiAssistantEnabled,
        preferredLanguages,
      };
      const res =
        selectedId === 'new'
          ? await apiFetch<{ business: BusinessDto }>('/api/admin/businesses', {
              method: 'POST',
              requireAuth: true,
              body: JSON.stringify(payload),
            })
          : await apiFetch<{ business: BusinessDto }>(`/api/admin/businesses/${selectedId}`, {
              method: 'PATCH',
              requireAuth: true,
              body: JSON.stringify(payload),
            });
      setNotice('Business tenant saved.');
      loadAll(res.business.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save business.');
    } finally {
      setSavingBiz(false);
    }
  };

  const handleSaveLinks = async () => {
    if (selectedId === 'new') return;
    setSavingLinks(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/businesses/${selectedId}/links`, {
        method: 'PUT',
        requireAuth: true,
        body: JSON.stringify({
          links: links.map((l, idx) => ({
            linkType: l.linkType,
            label: l.label.trim() || HUB_LINK_LABELS[l.linkType],
            destinationUrl: l.destinationUrl.trim(),
            displayOrder: idx,
            isEnabled: l.isEnabled,
          })),
        }),
      });
      setNotice('Smart Hub link stack updated.');
      loadAll(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Smart Hub links.');
    } finally {
      setSavingLinks(false);
    }
  };

  const handleAttachQr = async () => {
    if (selectedId === 'new' || !qrToLinkId) return;
    setLinkingQr(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/businesses/${selectedId}/link-qrs`, {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({ qrCodeIds: [Number(qrToLinkId)], hubMode: true }),
      });
      setQrToLinkId('');
      setNotice('QR code attached to business in Smart Hub mode.');
      loadAll(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach QR code.');
    } finally {
      setLinkingQr(false);
    }
  };

  const moveLink = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= links.length) return;
    const copy = [...links];
    const [removed] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, removed);
    setLinks(copy);
  };

  const selectedBiz =
    selectedId !== 'new' ? businesses.find((b) => b.id === selectedId) ?? null : null;

  return (
    <WorkspaceShell
      mode="admin"
      breadcrumb="Admin / Businesses & Smart Hub"
      action={
        <button
          type="button"
          onClick={() => populateForm(null)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Business</span>
        </button>
      }
    >
      {loading ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading business tenants…</span>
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Business Selector List */}
            <aside className="lg:col-span-4 bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
              <div className="px-5 py-4 border-b border-white/[0.10] flex items-center justify-between">
                <span className="text-sm font-semibold text-white">Tenant Businesses</span>
                <span className="text-xs font-mono text-white/50">{businesses.length}</span>
              </div>
              <div className="divide-y divide-white/[0.08] max-h-[540px] overflow-y-auto">
                {businesses.length === 0 ? (
                  <div className="p-6 text-xs text-white/50">No businesses created yet.</div>
                ) : (
                  businesses.map((biz) => {
                    const active = biz.id === selectedId;
                    return (
                      <button
                        key={biz.id}
                        type="button"
                        onClick={() => populateForm(biz)}
                        className={`w-full text-left px-5 py-3.5 transition-colors ${
                          active ? 'bg-[#0B1A09]' : 'hover:bg-white/[0.04]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm font-semibold ${active ? 'text-[#68EF3F]' : 'text-white'}`}>
                            {biz.name}
                          </span>
                          <span className="text-[11px] font-mono text-white/55">
                            {BUSINESS_CATEGORY_LABELS[biz.categorySlug]}
                          </span>
                        </div>
                        <div className="text-xs text-white/50 mt-1 flex items-center justify-between">
                          <span>{biz.links.length} links · {biz.qrCodes.length} QRs</span>
                          <span className="font-mono">
                            {biz.usage.used}/{biz.usage.limit} AI
                          </span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right Column: Business Form + Smart Hub Links + Assigned QRs */}
            <div className="lg:col-span-8 space-y-6">
              <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.10]">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                    <h1 className="text-base font-semibold text-white">
                      {selectedId === 'new' ? 'Create Business Tenant' : `Manage: ${name}`}
                    </h1>
                    {selectedBiz && (
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded ${
                          selectedBiz.isPublished
                            ? 'bg-[#0F241B] text-[#58B58C]'
                            : 'bg-[#230E18] text-[#FF77B4]'
                        }`}
                      >
                        {selectedBiz.isPublished ? 'Published' : 'Draft'}
                      </span>
                    )}
                  </div>
                  {selectedBiz && (
                    <Link
                      to={`/admin/businesses/${selectedBiz.id}/links`}
                      onMouseEnter={() => prefetchRoute('/admin/businesses/links')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
                    >
                      <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open Link Manager &amp; Preview</span>
                    </Link>
                  )}
                </div>

                <form onSubmit={handleSaveBusiness} className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">Business Name</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">Category</label>
                      <select
                        value={categorySlug}
                        onChange={(e) => setCategorySlug(e.target.value as BusinessCategorySlug)}
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      >
                        {BUSINESS_CATEGORIES.map((c) => (
                          <option key={c} value={c} className="bg-[#141418] text-white">
                            {BUSINESS_CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">Branch</label>
                      <input
                        type="text"
                        value={branchName}
                        onChange={(e) => setBranchName(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">Owner Account</label>
                      <select
                        value={ownerUid}
                        onChange={(e) => setOwnerUid(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      >
                        <option value="" className="bg-[#141418] text-white">Default Admin</option>
                        {users.map((u) => (
                          <option key={u.uid} value={u.uid} className="bg-[#141418] text-white">
                            {u.displayName ? `${u.displayName} (${u.email})` : u.email}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">Monthly AI Quota</label>
                      <input
                        type="number"
                        min={0}
                        max={50000}
                        value={monthlyAiQuota}
                        onChange={(e) => setMonthlyAiQuota(Number(e.target.value))}
                        className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/75 mb-1">Description</label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {REVIEW_LANGUAGES.map((lang) => {
                        const checked = preferredLanguages.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() =>
                              setPreferredLanguages((prev) =>
                                prev.includes(lang)
                                  ? prev.length > 1
                                    ? prev.filter((l) => l !== lang)
                                    : prev
                                  : [...prev, lang]
                              )
                            }
                            className={`px-3 py-1.5 text-xs rounded-xl border ${
                              checked
                                ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C] font-semibold'
                                : 'bg-[#141418] border-white/[0.14] text-white/75'
                            }`}
                          >
                            {REVIEW_LANGUAGE_LABELS[lang]}
                          </button>
                        );
                      })}
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiAssistantEnabled}
                        onChange={(e) => setAiAssistantEnabled(e.target.checked)}
                      />
                      <span>AI Assistant Enabled</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={savingBiz}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                  >
                    {savingBiz ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>{selectedId === 'new' ? 'Create Business' : 'Update Business'}</span>
                  </button>
                </form>
              </section>

              {selectedBiz && (
                <>
                  {/* Multi-Link Smart Hub Manager */}
                  <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-4">
                    <div className="flex items-center justify-between pb-3 border-b border-white/[0.10]">
                      <div className="flex items-center gap-2">
                        <Link2 className="w-4 h-4 text-[#68EF3F]" />
                        <h2 className="text-sm font-semibold text-white">Smart Hub Action Links</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setLinks((prev) => [
                            ...prev,
                            {
                              linkType: 'whatsapp',
                              label: 'WhatsApp Us',
                              destinationUrl: '',
                              isEnabled: true,
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#68EF3F] bg-white/[0.06] border border-white/[0.12] rounded-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Link</span>
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {links.map((link, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-2xl bg-[#141418] border border-white/[0.12] space-y-2"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={link.linkType}
                              onChange={(e) => {
                                const t = e.target.value as HubLinkType;
                                setLinks((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, linkType: t, label: HUB_LINK_LABELS[t] } : row
                                  )
                                );
                              }}
                              className="px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.14] rounded-xl text-white"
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
                                setLinks((prev) =>
                                  prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row))
                                )
                              }
                              placeholder="Button label"
                              className="flex-1 min-w-[140px] px-2.5 py-1.5 text-xs bg-[#0D0D10] border border-white/[0.14] rounded-xl text-white"
                            />

                            <label className="inline-flex items-center gap-1.5 text-xs text-white/75 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={link.isEnabled}
                                onChange={(e) =>
                                  setLinks((prev) =>
                                    prev.map((row, i) =>
                                      i === idx ? { ...row, isEnabled: e.target.checked } : row
                                    )
                                  )
                                }
                              />
                              <span>Enabled</span>
                            </label>

                            <button
                              type="button"
                              onClick={() => moveLink(idx, -1)}
                              aria-label="Move up"
                              className="p-1.5 text-white/55 hover:text-white"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveLink(idx, 1)}
                              aria-label="Move down"
                              className="p-1.5 text-white/55 hover:text-white"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setLinks((prev) => prev.filter((_, i) => i !== idx))}
                              aria-label="Delete link"
                              className="p-1.5 text-white/55 hover:text-[#FF77B4]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <input
                            type="text"
                            value={link.destinationUrl}
                            onChange={(e) =>
                              setLinks((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, destinationUrl: e.target.value } : row
                                )
                              )
                            }
                            placeholder={
                              link.linkType === 'whatsapp'
                                ? 'WhatsApp digits (e.g. 919876543210) or https://wa.me/...'
                                : 'https://...'
                            }
                            className="w-full px-3 py-1.5 text-xs font-mono bg-[#0D0D10] border border-white/[0.14] rounded-xl text-white"
                          />
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={savingLinks}
                      onClick={handleSaveLinks}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                    >
                      {savingLinks && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Save Smart Hub Links</span>
                    </button>
                  </section>

                  {/* QR Code Binding */}
                  <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-4">
                    <div className="flex items-center gap-2 pb-3 border-b border-white/[0.10]">
                      <QrCode className="w-4 h-4 text-[#A9B2FF]" />
                      <h2 className="text-sm font-semibold text-white">Linked Smart Hub QR Codes</h2>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <select
                        value={qrToLinkId}
                        onChange={(e) => setQrToLinkId(Number(e.target.value) || '')}
                        className="flex-1 min-w-[220px] px-3 py-2 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      >
                        <option value="" className="bg-[#141418] text-white">Select an active QR code to bind…</option>
                        {allQrs.map((q) => (
                          <option key={q.id} value={q.id} className="bg-[#141418] text-white">
                            {q.publicCode} ({q.status}) {q.businessName ? `· ${q.businessName}` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!qrToLinkId || linkingQr}
                        onClick={handleAttachQr}
                        className="px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                      >
                        {linkingQr ? 'Linking…' : 'Attach & Enable Smart Hub'}
                      </button>
                    </div>

                    {selectedBiz.qrCodes.length > 0 && (
                      <div className="divide-y divide-white/[0.08] border border-white/[0.10] rounded-2xl bg-[#141418]">
                        {selectedBiz.qrCodes.map((q) => (
                          <div key={q.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                            <span className="font-mono font-semibold text-white">{q.publicCode}</span>
                            <div className="flex items-center gap-3">
                              <Link
                                to={`/hub/${encodeURIComponent(q.publicCode)}`}
                                target="_blank"
                                className="text-[#68EF3F] hover:underline inline-flex items-center gap-1"
                              >
                                <span>Preview Hub</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                              <Link
                                to={`/review/${encodeURIComponent(q.publicCode)}`}
                                target="_blank"
                                className="text-[#A9B2FF] hover:underline"
                              >
                                Review Flow
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
