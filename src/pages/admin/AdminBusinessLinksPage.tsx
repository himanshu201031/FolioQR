import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Building2,
  Check,
  Download,
  ExternalLink,
  Eye,
  GripVertical,
  Link2,
  Loader2,
  MousePointerClick,
  Pencil,
  Plus,
  QrCode,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BusinessLogoUploader } from '../../components/BusinessLogoUploader.tsx';
import { HubLinkTypeIcon, SmartHubView } from '../../components/SmartHubView.tsx';
import { StatusText } from '../../components/StatusText.tsx';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch, downloadAuthorizedFile } from '../../lib/api.ts';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_CATEGORY_LABELS,
  HUB_LINK_LABELS,
  HUB_LINK_TYPES,
  REVIEW_LANGUAGES,
  REVIEW_LANGUAGE_LABELS,
  SMART_HUB_THEME_LABELS,
  SMART_HUB_THEME_PRESETS,
  validateBusinessLogoInput,
  validateHubLinkUrl,
  type BusinessCategorySlug,
  type HubLinkType,
  type ReviewLanguage,
  type SmartHubThemePreset,
} from '../../lib/validation/qr.ts';
import type {
  BusinessDto,
  BusinessHubAnalyticsDto,
  BusinessLinkDto,
  BusinessUsageDto,
  PublicSmartHubDto,
  QrCodeDto,
} from '../../types/domain.ts';

interface AdminBusinessDetailResponse {
  business: BusinessDto;
  links: BusinessLinkDto[];
  qrCodes: QrCodeDto[];
  usage: BusinessUsageDto;
}

function getDestinationPlaceholder(type: HubLinkType): string {
  switch (type) {
    case 'google_review':
      return 'https://g.page/r/your-business/review';
    case 'whatsapp':
      return '919876543210 or https://wa.me/919876543210';
    case 'instagram':
      return 'https://instagram.com/yourhandle';
    case 'facebook':
      return 'https://facebook.com/yourpage';
    case 'maps':
      return 'https://maps.app.goo.gl/yourplace';
    case 'youtube':
      return 'https://youtube.com/@yourchannel';
    case 'linkedin':
      return 'https://linkedin.com/company/yourcompany';
    case 'booking':
      return 'https://calendly.com/your-salon or tel:+919876543210';
    case 'menu':
      return 'https://yourdomain.in/menu.pdf';
    case 'custom':
      return 'https://... or tel:+919876543210';
    case 'website':
    default:
      return 'https://yourdomain.in';
  }
}

export function AdminBusinessLinksPage() {
  const { businessId = '' } = useParams<{ businessId: string }>();
  const numericBusinessId = Number(businessId);

  const [detail, setDetail] = useState<AdminBusinessDetailResponse | null>(null);
  const [previewHub, setPreviewHub] = useState<PublicSmartHubDto | null>(null);
  const [analytics, setAnalytics] = useState<BusinessHubAnalyticsDto | null>(null);
  const [unassignedQrs, setUnassignedQrs] = useState<QrCodeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'manager' | 'qrs' | 'preview'>('manager');
  const [previewWidth, setPreviewWidth] = useState<'mobile' | 'desktop'>('mobile');

  // Business Profile Form State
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
  const [aiAssistantEnabled, setAiAssistantEnabled] = useState(true);
  const [monthlyAiQuota, setMonthlyAiQuota] = useState(250);
  const [preferredLanguages, setPreferredLanguages] = useState<ReviewLanguage[]>(['en', 'hi', 'hinglish']);
  const [profileDirty, setProfileDirty] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Add Link Form State
  const [newType, setNewType] = useState<HubLinkType>('google_review');
  const [newLabel, setNewLabel] = useState(HUB_LINK_LABELS.google_review);
  const [newLabelCustomized, setNewLabelCustomized] = useState(false);
  const [newDescription, setNewDescription] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newEnabled, setNewEnabled] = useState(true);
  const [addingLink, setAddingLink] = useState(false);

  // Inline Edit Link State
  const [editingLinkId, setEditingLinkId] = useState<number | null>(null);
  const [editType, setEditType] = useState<HubLinkType>('website');
  const [editLabel, setEditLabel] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [savingLinkId, setSavingLinkId] = useState<number | null>(null);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<BusinessLinkDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Drag & Drop State
  const [draggedLinkId, setDraggedLinkId] = useState<number | null>(null);
  const [reordering, setReordering] = useState(false);

  // QR Generation & Attachment
  const [generatingQr, setGeneratingQr] = useState(false);
  const [selectedExistingQrId, setSelectedExistingQrId] = useState<number | ''>('');
  const [attachingQr, setAttachingQr] = useState(false);

  const hasUnsavedChanges = profileDirty || editingLinkId !== null || newUrl.trim().length > 0;

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);

  const syncProfileForm = useCallback((biz: BusinessDto) => {
    setName(biz.name);
    setCategorySlug(biz.categorySlug);
    setBranchName(biz.branchName ?? '');
    setPublicAddress(biz.publicAddress ?? '');
    setOpeningHours(biz.openingHours ?? '');
    setContactPhone(biz.contactPhone ?? '');
    setDescription(biz.description ?? '');
    setLogoUrl(biz.logoUrl ?? '');
    setThemePreset(biz.themePreset ?? 'obsidian_neon');
    setIsPublished(biz.isPublished ?? true);
    setAiAssistantEnabled(biz.aiAssistantEnabled);
    setMonthlyAiQuota(biz.monthlyAiQuota);
    setPreferredLanguages(
      biz.preferredLanguages?.length ? biz.preferredLanguages : ['en', 'hi', 'hinglish']
    );
    setProfileDirty(false);
  }, []);

  const refreshPreviewAndAnalytics = useCallback(async () => {
    if (!Number.isSafeInteger(numericBusinessId) || numericBusinessId <= 0) return;
    try {
      const [prevRes, analRes] = await Promise.all([
        apiFetch<PublicSmartHubDto>(`/api/admin/businesses/${numericBusinessId}/preview`, {
          requireAuth: true,
        }),
        apiFetch<BusinessHubAnalyticsDto>(`/api/admin/businesses/${numericBusinessId}/analytics`, {
          requireAuth: true,
        }),
      ]);
      setPreviewHub(prevRes);
      setAnalytics(analRes);
    } catch {
      // Non-fatal refresh warning
    }
  }, [numericBusinessId]);

  const loadWorkspace = useCallback(async () => {
    if (!Number.isSafeInteger(numericBusinessId) || numericBusinessId <= 0) {
      setError('Invalid business ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [detRes, prevRes, analRes, allQrsRes] = await Promise.all([
        apiFetch<AdminBusinessDetailResponse>(`/api/admin/businesses/${numericBusinessId}`, {
          requireAuth: true,
        }),
        apiFetch<PublicSmartHubDto>(`/api/admin/businesses/${numericBusinessId}/preview`, {
          requireAuth: true,
        }),
        apiFetch<BusinessHubAnalyticsDto>(`/api/admin/businesses/${numericBusinessId}/analytics`, {
          requireAuth: true,
        }),
        apiFetch<{ qrCodes: QrCodeDto[] }>('/api/qr-codes', { requireAuth: true }),
      ]);
      setDetail(detRes);
      setPreviewHub(prevRes);
      setAnalytics(analRes);
      setUnassignedQrs(
        allQrsRes.qrCodes.filter((q) => q.businessId !== numericBusinessId)
      );
      syncProfileForm(detRes.business);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Business Smart Hub.');
    } finally {
      setLoading(false);
    }
  }, [numericBusinessId, syncProfileForm]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const logoCheck = validateBusinessLogoInput(logoUrl);
    if (!logoCheck.valid) {
      setError(logoCheck.error ?? 'Invalid logo.');
      return;
    }

    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ business: BusinessDto }>(
        `/api/admin/businesses/${numericBusinessId}`,
        {
          method: 'PATCH',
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
            aiAssistantEnabled,
            monthlyAiQuota: Number(monthlyAiQuota) || 250,
            preferredLanguages,
          }),
        }
      );
      setDetail((prev) => (prev ? { ...prev, business: res.business } : prev));
      syncProfileForm(res.business);
      setNotice('Business Smart Hub profile saved and synced.');
      await refreshPreviewAndAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save business profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddLink = async (e: FormEvent) => {
    e.preventDefault();
    const check = validateHubLinkUrl(newType, newUrl);
    if (!check.valid) {
      setError(check.error ?? 'Invalid destination URL.');
      return;
    }

    setAddingLink(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ link: BusinessLinkDto }>(
        `/api/admin/businesses/${numericBusinessId}/links`,
        {
          method: 'POST',
          requireAuth: true,
          body: JSON.stringify({
            linkType: newType,
            label: newLabel.trim() || HUB_LINK_LABELS[newType],
            description: newDescription.trim() || null,
            destinationUrl: newUrl.trim(),
            displayOrder: detail?.links.length ?? 0,
            isEnabled: newEnabled,
          }),
        }
      );
      setDetail((prev) =>
        prev ? { ...prev, links: [...prev.links, res.link] } : prev
      );
      setNewUrl('');
      setNewDescription('');
      setNewLabel(HUB_LINK_LABELS[newType]);
      setNewLabelCustomized(false);
      setNotice(`Added "${res.link.label}" to Smart Hub.`);
      await refreshPreviewAndAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add link.');
    } finally {
      setAddingLink(false);
    }
  };

  const beginEditLink = (link: BusinessLinkDto) => {
    setEditingLinkId(link.id);
    setEditType(link.linkType);
    setEditLabel(link.label);
    setEditDescription(link.description ?? '');
    setEditUrl(link.destinationUrl);
    setError(null);
  };

  const handleSaveEditLink = async (linkId: number) => {
    const check = validateHubLinkUrl(editType, editUrl);
    if (!check.valid) {
      setError(check.error ?? 'Invalid destination URL.');
      return;
    }
    setSavingLinkId(linkId);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ link: BusinessLinkDto }>(
        `/api/admin/businesses/${numericBusinessId}/links/${linkId}`,
        {
          method: 'PATCH',
          requireAuth: true,
          body: JSON.stringify({
            linkType: editType,
            label: editLabel.trim() || HUB_LINK_LABELS[editType],
            description: editDescription.trim() || null,
            destinationUrl: editUrl.trim(),
          }),
        }
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              links: prev.links.map((l) => (l.id === linkId ? res.link : l)),
            }
          : prev
      );
      setEditingLinkId(null);
      setNotice(`Updated "${res.link.label}". Live QR pages reflect this change immediately.`);
      await refreshPreviewAndAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update link.');
    } finally {
      setSavingLinkId(null);
    }
  };

  const handleToggleLinkEnabled = async (link: BusinessLinkDto) => {
    setSavingLinkId(link.id);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ link: BusinessLinkDto }>(
        `/api/admin/businesses/${numericBusinessId}/links/${link.id}`,
        {
          method: 'PATCH',
          requireAuth: true,
          body: JSON.stringify({ isEnabled: !link.isEnabled }),
        }
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              links: prev.links.map((l) => (l.id === link.id ? res.link : l)),
            }
          : prev
      );
      setNotice(
        res.link.isEnabled
          ? `Enabled "${res.link.label}" on public Smart Hub.`
          : `Disabled "${res.link.label}" (hidden from public Smart Hub).`
      );
      await refreshPreviewAndAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to toggle link status.');
    } finally {
      setSavingLinkId(null);
    }
  };

  const confirmDeleteLink = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/businesses/${numericBusinessId}/links/${deleteTarget.id}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setDetail((prev) =>
        prev
          ? { ...prev, links: prev.links.filter((l) => l.id !== deleteTarget.id) }
          : prev
      );
      setNotice(
        `Removed "${deleteTarget.label}". All printed QR codes for this business remain active.`
      );
      setDeleteTarget(null);
      await refreshPreviewAndAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove link.');
    } finally {
      setDeleting(false);
    }
  };

  const persistReorder = async (nextLinks: BusinessLinkDto[]) => {
    setReordering(true);
    setError(null);
    setDetail((prev) => (prev ? { ...prev, links: nextLinks } : prev));
    try {
      const res = await apiFetch<{ links: BusinessLinkDto[] }>(
        `/api/admin/businesses/${numericBusinessId}/links/reorder`,
        {
          method: 'PUT',
          requireAuth: true,
          body: JSON.stringify({ linkIds: nextLinks.map((l) => l.id) }),
        }
      );
      setDetail((prev) => (prev ? { ...prev, links: res.links } : prev));
      setNotice('Button display order updated.');
      await refreshPreviewAndAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save new link order.');
      await loadWorkspace();
    } finally {
      setReordering(false);
    }
  };

  const handleMoveLink = (index: number, delta: -1 | 1) => {
    if (!detail) return;
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= detail.links.length) return;
    const copy = [...detail.links];
    const [moved] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, moved);
    void persistReorder(copy);
  };

  const handleDropOnLink = (targetLinkId: number) => {
    if (!detail || draggedLinkId === null || draggedLinkId === targetLinkId) return;
    const fromIdx = detail.links.findIndex((l) => l.id === draggedLinkId);
    const toIdx = detail.links.findIndex((l) => l.id === targetLinkId);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...detail.links];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDraggedLinkId(null);
    void persistReorder(copy);
  };

  const handleGenerateQr = async () => {
    setGeneratingQr(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ qrCode: QrCodeDto; permanentUrl: string }>(
        `/api/admin/businesses/${numericBusinessId}/generate-qr`,
        {
          method: 'POST',
          requireAuth: true,
          body: JSON.stringify({ category: 'google_review', destinationLabel: 'Smart Hub' }),
        }
      );
      setDetail((prev) =>
        prev ? { ...prev, qrCodes: [res.qrCode, ...prev.qrCodes] } : prev
      );
      setNotice(`Generated new Smart Hub QR code ${res.qrCode.publicCode}.`);
      await refreshPreviewAndAnalytics();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate Smart Hub QR code.');
    } finally {
      setGeneratingQr(false);
    }
  };

  const handleAttachExistingQr = async () => {
    if (!selectedExistingQrId) return;
    setAttachingQr(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/businesses/${numericBusinessId}/link-qrs`, {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({ qrCodeIds: [Number(selectedExistingQrId)], hubMode: true }),
      });
      setSelectedExistingQrId('');
      setNotice('QR code assigned to this business in Smart Hub mode.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach QR code.');
    } finally {
      setAttachingQr(false);
    }
  };

  const enabledCount = useMemo(
    () => detail?.links.filter((l) => l.isEnabled).length ?? 0,
    [detail]
  );

  return (
    <WorkspaceShell
      mode="admin"
      breadcrumb={`Admin / Businesses / ${detail?.business.name ?? `#${businessId}`} / Smart Hub`}
      action={
        <div className="flex items-center gap-2">
          <Link
            to="/admin/businesses"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white/80 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] rounded-xl"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>All Businesses</span>
          </Link>
          {detail && (
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Smart Hub</span>
            </button>
          )}
        </div>
      }
    >
      {loading ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading Smart Hub Link Manager…</span>
        </div>
      ) : !detail ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <p className="text-sm text-[#FF77B4]">{error ?? 'Business not found.'}</p>
          <Link
            to="/admin/businesses"
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] rounded-xl"
          >
            Back to Businesses
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Status Header & Tabs */}
          <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold text-white">{detail.business.name}</h1>
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-md ${
                    detail.business.isPublished
                      ? 'bg-[#0F241B] text-[#58B58C] border border-[#58B58C]/30'
                      : 'bg-[#230E18] text-[#FF77B4] border border-[#FF77B4]/30'
                  }`}
                >
                  {detail.business.isPublished ? 'Published Live' : 'Draft / Unpublished'}
                </span>
                <span className="text-xs font-mono text-white/50">
                  {enabledCount} enabled · {detail.qrCodes.length} QRs
                </span>
              </div>
              <p className="text-xs text-white/55 mt-1">
                Edit destination buttons, reorder layout, or update branding—your printed QR codes keep working without reprinting.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('manager')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                  activeTab === 'manager'
                    ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C]'
                    : 'bg-[#141418] border-white/[0.14] text-white/75 hover:text-white'
                }`}
              >
                Links &amp; Profile
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('qrs')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                  activeTab === 'qrs'
                    ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C]'
                    : 'bg-[#141418] border-white/[0.14] text-white/75 hover:text-white'
                }`}
              >
                QR Codes ({detail.qrCodes.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('preview');
                  void refreshPreviewAndAnalytics();
                }}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                  activeTab === 'preview'
                    ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C]'
                    : 'bg-[#141418] border-white/[0.14] text-white/75 hover:text-white'
                }`}
              >
                Preview &amp; Analytics
              </button>
            </div>
          </div>

          {hasUnsavedChanges && (
            <div className="flex items-center gap-2 text-xs text-[#FFB37A] bg-[#24190E] border border-[#FFB37A]/35 rounded-2xl px-4 py-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>You have unsaved edits on this page. Save before leaving.</span>
            </div>
          )}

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

          {activeTab === 'manager' && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* Left Column: Business Profile Settings */}
              <section className="xl:col-span-5 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 h-fit">
                <div className="flex items-center gap-2 pb-4 border-b border-white/[0.10]">
                  <Building2 className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-white">Business Profile Settings</h2>
                </div>

                <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                  <BusinessLogoUploader
                    value={logoUrl}
                    onChange={(next) => {
                      setLogoUrl(next);
                      setProfileDirty(true);
                    }}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">
                        Business Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setProfileDirty(true);
                        }}
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">
                        Business Category
                      </label>
                      <select
                        value={categorySlug}
                        onChange={(e) => {
                          setCategorySlug(e.target.value as BusinessCategorySlug);
                          setProfileDirty(true);
                        }}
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">
                        Branch / Area (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={branchName}
                        onChange={(e) => {
                          setBranchName(e.target.value);
                          setProfileDirty(true);
                        }}
                        placeholder="e.g., Indiranagar"
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">
                        Public Contact Phone (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={contactPhone}
                        onChange={(e) => {
                          setContactPhone(e.target.value);
                          setProfileDirty(true);
                        }}
                        placeholder="+91 98765 43210"
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/75 mb-1">
                      Public Address (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      value={publicAddress}
                      onChange={(e) => {
                        setPublicAddress(e.target.value);
                        setProfileDirty(true);
                      }}
                      placeholder="100 Feet Rd, Bengaluru"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/75 mb-1">
                      Opening Hours (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={openingHours}
                      onChange={(e) => {
                        setOpeningHours(e.target.value);
                        setProfileDirty(true);
                      }}
                      placeholder="Mon–Sun · 8:00 AM – 10:30 PM"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/75 mb-1">
                      Short Tagline / Description
                    </label>
                    <textarea
                      rows={2}
                      maxLength={320}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        setProfileDirty(true);
                      }}
                      placeholder="Specialty coffee, fresh bakes & cozy seating"
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">
                        Public Landing Theme Preset
                      </label>
                      <select
                        value={themePreset}
                        onChange={(e) => {
                          setThemePreset(e.target.value as SmartHubThemePreset);
                          setProfileDirty(true);
                        }}
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      >
                        {SMART_HUB_THEME_PRESETS.map((preset) => (
                          <option key={preset} value={preset} className="bg-[#141418] text-white">
                            {SMART_HUB_THEME_LABELS[preset]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">
                        Monthly AI Quota
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50000}
                        value={monthlyAiQuota}
                        onChange={(e) => {
                          setMonthlyAiQuota(Number(e.target.value));
                          setProfileDirty(true);
                        }}
                        className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-white/75">
                      AI Review Languages
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {REVIEW_LANGUAGES.map((lang) => {
                        const checked = preferredLanguages.includes(lang);
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => {
                              setProfileDirty(true);
                              setPreferredLanguages((prev) =>
                                prev.includes(lang)
                                  ? prev.length > 1
                                    ? prev.filter((l) => l !== lang)
                                    : prev
                                  : [...prev, lang]
                              );
                            }}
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
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-center justify-between p-3 rounded-2xl bg-[#141418] border border-white/[0.12] cursor-pointer">
                      <span className="text-xs">
                        <span className="font-semibold text-white block">
                          Publish Smart Hub to Customers
                        </span>
                        <span className="text-white/55">
                          When off, public QR scans display an unavailable message.
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={isPublished}
                        onChange={(e) => {
                          setIsPublished(e.target.checked);
                          setProfileDirty(true);
                        }}
                      />
                    </label>

                    <label className="flex items-center justify-between p-3 rounded-2xl bg-[#141418] border border-white/[0.12] cursor-pointer">
                      <span className="text-xs">
                        <span className="font-semibold text-white block">
                          AI Review Assistant Enabled
                        </span>
                        <span className="text-white/55">
                          Allow customers to draft reviews before opening Google.
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={aiAssistantEnabled}
                        onChange={(e) => {
                          setAiAssistantEnabled(e.target.checked);
                          setProfileDirty(true);
                        }}
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                  >
                    {savingProfile ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Save &amp; Publish Profile Settings</span>
                  </button>
                </form>
              </section>

              {/* Right Column: Link Manager + Add Link */}
              <div className="xl:col-span-7 space-y-6">
                {/* Add New Destination Button */}
                <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
                  <div className="flex items-center gap-2 pb-4 border-b border-white/[0.10]">
                    <Plus className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-white">Add Destination Button</h2>
                  </div>

                  <form onSubmit={handleAddLink} className="mt-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-white/75 mb-1">
                          Link Type
                        </label>
                        <select
                          value={newType}
                          onChange={(e) => {
                            const nextType = e.target.value as HubLinkType;
                            setNewType(nextType);
                            if (!newLabelCustomized) {
                              setNewLabel(HUB_LINK_LABELS[nextType]);
                            }
                          }}
                          className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                        >
                          {HUB_LINK_TYPES.map((t) => (
                            <option key={t} value={t} className="bg-[#141418] text-white">
                              {HUB_LINK_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-white/75 mb-1">
                          Button Display Label
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={60}
                          value={newLabel}
                          onChange={(e) => {
                            setNewLabel(e.target.value);
                            setNewLabelCustomized(true);
                          }}
                          placeholder="e.g., Order via WhatsApp"
                          className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-white/75 mb-1">
                        Destination URL
                      </label>
                      <input
                        type="text"
                        required
                        value={newUrl}
                        onChange={(e) => setNewUrl(e.target.value)}
                        placeholder={getDestinationPlaceholder(newType)}
                        className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35"
                      />
                      <p className="text-[11px] text-white/45 mt-1">
                        {newType === 'whatsapp'
                          ? 'Enter phone digits with country code (e.g., 919876543210) or an https://wa.me/... link.'
                          : newType === 'booking' || newType === 'custom'
                            ? 'Accepts public https:// URLs or tel:+919876543210.'
                            : 'Must start with https:// and point to a public destination.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-medium text-white/75 mb-1">
                          Optional Subtext
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={newDescription}
                          onChange={(e) => setNewDescription(e.target.value)}
                          placeholder="e.g., Instant table booking"
                          className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-white/80 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newEnabled}
                            onChange={(e) => setNewEnabled(e.target.checked)}
                          />
                          <span>Enabled immediately</span>
                        </label>
                        <button
                          type="submit"
                          disabled={addingLink}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                        >
                          {addingLink ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          <span>Add Link</span>
                        </button>
                      </div>
                    </div>
                  </form>
                </section>

                {/* Saved Links List */}
                <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-white/[0.10]">
                    <div className="flex items-center gap-2">
                      <Link2 className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                      <h2 className="text-base font-semibold text-white">
                        Configured Destination Links ({detail.links.length})
                      </h2>
                    </div>
                    {reordering && (
                      <span className="text-xs text-[#68EF3F] inline-flex items-center gap-1">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Saving order…
                      </span>
                    )}
                  </div>

                  {detail.links.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-[#141418] border border-white/[0.10] text-center text-xs text-white/55">
                      No destination links added yet. Use the form above to add Google Reviews, WhatsApp, Instagram, Maps, or custom links.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {detail.links.map((link, idx) => {
                        const isEditing = editingLinkId === link.id;
                        return (
                          <div
                            key={link.id}
                            draggable={!isEditing}
                            onDragStart={() => setDraggedLinkId(link.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => handleDropOnLink(link.id)}
                            className={`p-4 rounded-2xl bg-[#141418] border transition-colors ${
                              draggedLinkId === link.id
                                ? 'border-[#68EF3F]'
                                : 'border-white/[0.12]'
                            }`}
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                  <select
                                    value={editType}
                                    onChange={(e) => setEditType(e.target.value as HubLinkType)}
                                    className="px-3 py-2 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white"
                                  >
                                    {HUB_LINK_TYPES.map((t) => (
                                      <option key={t} value={t} className="bg-[#0D0D10] text-white">
                                        {HUB_LINK_LABELS[t]}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    maxLength={60}
                                    value={editLabel}
                                    onChange={(e) => setEditLabel(e.target.value)}
                                    placeholder="Button label"
                                    className="px-3 py-2 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white"
                                  />
                                </div>
                                <input
                                  type="text"
                                  value={editUrl}
                                  onChange={(e) => setEditUrl(e.target.value)}
                                  placeholder={getDestinationPlaceholder(editType)}
                                  className="w-full px-3 py-2 text-xs font-mono bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white"
                                />
                                <input
                                  type="text"
                                  maxLength={120}
                                  value={editDescription}
                                  onChange={(e) => setEditDescription(e.target.value)}
                                  placeholder="Optional description"
                                  className="w-full px-3 py-2 text-xs bg-[#0D0D10] border border-white/[0.16] rounded-xl text-white"
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingLinkId(null)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-white/75 bg-white/[0.06] rounded-xl"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    <span>Cancel</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingLinkId === link.id}
                                    onClick={() => handleSaveEditLink(link.id)}
                                    className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                                  >
                                    {savingLinkId === link.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Check className="w-3.5 h-3.5" />
                                    )}
                                    <span>Save Link</span>
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-start gap-3 min-w-0">
                                  <span
                                    title="Drag to reorder"
                                    className="mt-1 text-white/35 cursor-grab active:cursor-grabbing shrink-0"
                                  >
                                    <GripVertical className="w-4 h-4" aria-hidden="true" />
                                  </span>
                                  <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#0D0D10] border border-white/[0.10]">
                                    <HubLinkTypeIcon linkType={link.linkType} />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-sm font-semibold text-white truncate">
                                        {link.label}
                                      </span>
                                      <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-[#0D0D10] text-white/65 border border-white/[0.10]">
                                        #{idx + 1} · {HUB_LINK_LABELS[link.linkType]}
                                      </span>
                                      <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-[#0D0D10] text-[#68EF3F] border border-white/[0.10]">
                                        {link.clickCount} clicks
                                      </span>
                                    </div>
                                    <div className="text-xs font-mono text-white/55 truncate mt-1">
                                      {link.destinationUrl}
                                    </div>
                                    {link.description && (
                                      <div className="text-xs text-white/45 mt-0.5 truncate">
                                        {link.description}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                                  <button
                                    type="button"
                                    disabled={savingLinkId === link.id}
                                    onClick={() => handleToggleLinkEnabled(link)}
                                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors ${
                                      link.isEnabled
                                        ? 'bg-[#0F241B] text-[#58B58C] border-[#58B58C]/35'
                                        : 'bg-white/[0.06] text-white/55 border-white/[0.12]'
                                    }`}
                                  >
                                    {link.isEnabled ? 'Enabled' : 'Disabled'}
                                  </button>

                                  <button
                                    type="button"
                                    disabled={idx === 0 || reordering}
                                    onClick={() => handleMoveLink(idx, -1)}
                                    aria-label={`Move ${link.label} up`}
                                    className="p-1.5 text-white/55 hover:text-white disabled:opacity-25 rounded-lg hover:bg-white/[0.06]"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === detail.links.length - 1 || reordering}
                                    onClick={() => handleMoveLink(idx, 1)}
                                    aria-label={`Move ${link.label} down`}
                                    className="p-1.5 text-white/55 hover:text-white disabled:opacity-25 rounded-lg hover:bg-white/[0.06]"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => beginEditLink(link)}
                                    aria-label={`Edit ${link.label}`}
                                    className="p-1.5 text-white/55 hover:text-[#68EF3F] rounded-lg hover:bg-white/[0.06]"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(link)}
                                    aria-label={`Delete ${link.label}`}
                                    className="p-1.5 text-white/55 hover:text-[#FF77B4] rounded-lg hover:bg-white/[0.06]"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {activeTab === 'qrs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-5 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-5 h-fit">
                <div className="flex items-center gap-2 pb-3 border-b border-white/[0.10]">
                  <QrCode className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                  <h2 className="text-base font-semibold text-white">Generate or Assign QR Code</h2>
                </div>

                <div className="space-y-3">
                  <p className="text-xs text-white/60 leading-relaxed">
                    Each QR code encodes only a permanent short URL (<code className="text-[#68EF3F]">/q/CODE</code>) on our domain—never hardcoded destination links.
                  </p>
                  <button
                    type="button"
                    disabled={generatingQr}
                    onClick={handleGenerateQr}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                  >
                    {generatingQr ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Generate New Smart Hub QR Code</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-white/[0.10] space-y-2.5">
                  <label className="block text-xs font-medium text-white/75">
                    Or Assign an Existing QR Code
                  </label>
                  <select
                    value={selectedExistingQrId}
                    onChange={(e) => setSelectedExistingQrId(Number(e.target.value) || '')}
                    className="w-full px-3 py-2 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                  >
                    <option value="" className="bg-[#141418] text-white">
                      Select an existing QR code…
                    </option>
                    {unassignedQrs.map((q) => (
                      <option key={q.id} value={q.id} className="bg-[#141418] text-white">
                        {q.publicCode} ({q.status}) {q.businessName ? `· ${q.businessName}` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedExistingQrId || attachingQr}
                    onClick={handleAttachExistingQr}
                    className="w-full px-4 py-2 text-xs font-semibold text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] disabled:opacity-40 rounded-xl"
                  >
                    {attachingQr ? 'Assigning…' : 'Assign Selected QR to This Business'}
                  </button>
                </div>
              </section>

              <section className="lg:col-span-7 bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
                <div className="px-6 py-4 border-b border-white/[0.10] flex items-center justify-between">
                  <h2 className="text-base font-semibold text-white">
                    Assigned Smart Hub QR Codes ({detail.qrCodes.length})
                  </h2>
                </div>
                {detail.qrCodes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-white/55">
                    No QR codes assigned to this business yet. Generate one on the left to start printing.
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.08]">
                    {detail.qrCodes.map((qr) => (
                      <div
                        key={qr.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-sm font-bold text-white">
                              {qr.publicCode}
                            </span>
                            <StatusText status={qr.status} />
                            <span className="text-xs font-mono text-white/50">
                              {qr.scanCount} scans
                            </span>
                          </div>
                          <div className="text-xs font-mono text-[#68EF3F]">
                            {window.location.origin}/q/{qr.publicCode}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void downloadAuthorizedFile(
                                `/api/qr-codes/${qr.id}/qr.png`,
                                `smart-hub-${qr.publicCode}.png`
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PNG</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void downloadAuthorizedFile(
                                `/api/qr-codes/${qr.id}/qr.svg`,
                                `smart-hub-${qr.publicCode}.svg`
                              )
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] rounded-xl"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>SVG</span>
                          </button>
                          <a
                            href={`/q/${encodeURIComponent(qr.publicCode)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#A9B2FF] bg-white/[0.06] border border-white/[0.12] rounded-xl"
                          >
                            <span>Open Live</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <Link
                            to={`/admin/qr-codes/${qr.id}`}
                            className="px-3 py-1.5 text-xs font-medium text-white/75 hover:text-white underline"
                          >
                            Manage Status
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'preview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Live Authorized Preview */}
              <section className="lg:col-span-6 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.10]">
                  <div className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-white">Live Customer Preview</h2>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewWidth('mobile')}
                      className={`px-2.5 py-1 text-xs rounded-lg ${
                        previewWidth === 'mobile'
                          ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                          : 'bg-[#141418] text-white/65'
                      }`}
                    >
                      Mobile
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewWidth('desktop')}
                      className={`px-2.5 py-1 text-xs rounded-lg ${
                        previewWidth === 'desktop'
                          ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                          : 'bg-[#141418] text-white/65'
                      }`}
                    >
                      Desktop
                    </button>
                  </div>
                </div>

                <div className="flex justify-center">
                  <div className={previewWidth === 'mobile' ? 'w-full max-w-[390px]' : 'w-full'}>
                    {previewHub ? (
                      <SmartHubView hub={previewHub} embeddedPreview />
                    ) : (
                      <div className="p-8 text-center text-xs text-white/55">
                        Preview unavailable.
                      </div>
                    )}
                  </div>
                </div>
              </section>

              {/* Smart Hub Analytics (Visits vs Button Clicks) */}
              <section className="lg:col-span-6 space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
                    <div className="flex items-center gap-2 text-xs text-white/55">
                      <BarChart3 className="w-4 h-4 text-[#68EF3F]" />
                      <span>QR Page Visits (14d / Total)</span>
                    </div>
                    <div className="text-2xl font-bold font-mono text-white mt-2 tabular-nums">
                      {analytics?.totalVisitsInWindow ?? 0} / {analytics?.totalVisitsAllTime ?? 0}
                    </div>
                  </div>
                  <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
                    <div className="flex items-center gap-2 text-xs text-white/55">
                      <MousePointerClick className="w-4 h-4 text-[#A9B2FF]" />
                      <span>Destination Clicks (14d / Total)</span>
                    </div>
                    <div className="text-2xl font-bold font-mono text-white mt-2 tabular-nums">
                      {analytics?.totalClicksInWindow ?? 0} / {analytics?.totalClicksAllTime ?? 0}
                    </div>
                  </div>
                </div>

                <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-3">
                  <h3 className="text-sm font-semibold text-white">Button Click Breakdown</h3>
                  {!analytics?.clicksByLink.length ? (
                    <p className="text-xs text-white/55">No link activity recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-white/[0.08]">
                      {analytics.clicksByLink.map((item) => (
                        <div
                          key={item.linkId}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <HubLinkTypeIcon linkType={item.linkType} />
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{item.label}</div>
                              <div className="text-white/50">{HUB_LINK_LABELS[item.linkType]}</div>
                            </div>
                          </div>
                          <div className="text-right font-mono shrink-0">
                            <div className="text-white font-semibold">{item.totalClicks} total</div>
                            <div className="text-[#68EF3F] text-[11px]">
                              {item.windowClicks} last 14d
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* Delete Link Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-link-title"
        >
          <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.14] rounded-3xl p-6 space-y-4">
            <h3 id="delete-link-title" className="text-base font-bold text-white">
              Delete "{deleteTarget.label}"?
            </h3>
            <p className="text-xs text-white/65 leading-relaxed">
              This removes the destination button from your Smart Hub page. Your printed QR codes for this business will stay active and unaffected.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-white bg-white/[0.08] hover:bg-white/[0.12] rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDeleteLink}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#C8235D] hover:bg-[#AD1D50] disabled:opacity-50 rounded-xl"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Remove Link</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
