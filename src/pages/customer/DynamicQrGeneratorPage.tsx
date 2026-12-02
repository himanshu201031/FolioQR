import {
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Grid2x2,
  KeyRound,
  Layers,
  Loader2,
  Printer,
  QrCode,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ReviewPrintCardsPanel } from '../../components/ReviewPrintCardsPanel.tsx';
import { StatusText } from '../../components/StatusText.tsx';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import {
  animateTemplateSwap,
  useDashboardEntrance,
  useTemplatePreviewEntrance,
} from '../../lib/animations.ts';
import {
  apiFetch,
  downloadAuthorizedFile,
  fetchAuthorizedText,
  postAuthorizedDownload,
} from '../../lib/api.ts';
import {
  CATEGORY_LABELS,
  PLATFORM_LABELS,
  QR_CATEGORIES,
  SOCIAL_PLATFORMS,
  type QrCategory,
  type SocialPlatform,
} from '../../lib/validation/qr.ts';
import type { QrBatchDto, QrCodeDto, QrTemplateDto } from '../../types/domain.ts';

interface GeneratedBatchItem {
  qrCode: QrCodeDto;
  oneTimeActivationSecret: string | null;
}

interface BatchGenerateResponse {
  batch: QrBatchDto;
  items: GeneratedBatchItem[];
}

interface BatchDetailResponse {
  batch: QrBatchDto;
  items: QrCodeDto[];
}

export function DynamicQrGeneratorPage() {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<QrCategory>('google_review');
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [quantity, setQuantity] = useState(10);
  const [businessName, setBusinessName] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [hubMode, setHubMode] = useState(false);

  const [templates, setTemplates] = useState<QrTemplateDto[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [loadingTemplates, setLoadingTemplates] = useState(true);

  const [batches, setBatches] = useState<QrBatchDto[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);

  const [activeBatch, setActiveBatch] = useState<QrBatchDto | null>(null);
  const [activeItems, setActiveItems] = useState<GeneratedBatchItem[]>([]);
  const [previewQrId, setPreviewQrId] = useState<number | null>(null);
  const [batchTemplates, setBatchTemplates] = useState<QrTemplateDto[]>([]);
  const [batchTemplateId, setBatchTemplateId] = useState<number | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [applyingTemplate, setApplyingTemplate] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const batchStudioRef = useRef<HTMLElement>(null);
  const batchSpecimenRef = useRef<HTMLDivElement>(null);

  useDashboardEntrance(pageRef, [loadingBatches]);
  useTemplatePreviewEntrance(batchStudioRef, [Boolean(activeBatch), batchTemplates.length]);

  const loadBatches = useCallback(() => {
    setLoadingBatches(true);
    apiFetch<{ batches: QrBatchDto[] }>('/api/batches', { requireAuth: true })
      .then((res) => setBatches(res.batches))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load batches.'))
      .finally(() => setLoadingBatches(false));
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    let active = true;
    setLoadingTemplates(true);
    apiFetch<{ templates: QrTemplateDto[] }>(
      `/api/public/templates?category=${encodeURIComponent(category)}`
    )
      .then((res) => {
        if (!active) return;
        setTemplates(res.templates);
        setSelectedTemplateId(res.templates[0]?.id ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load print templates.');
      })
      .finally(() => {
        if (active) setLoadingTemplates(false);
      });
    return () => {
      active = false;
    };
  }, [category]);

  useEffect(() => {
    if (!activeBatch) return;
    let active = true;
    apiFetch<{ templates: QrTemplateDto[] }>(
      `/api/public/templates?category=${encodeURIComponent(activeBatch.category)}`
    )
      .then((res) => {
        if (!active) return;
        setBatchTemplates(res.templates);
        setBatchTemplateId((prev) => {
          if (prev && res.templates.some((t) => t.id === prev)) return prev;
          return activeItems[0]?.qrCode.templateId ?? res.templates[0]?.id ?? null;
        });
      })
      .catch(() => {
        if (!active) return;
        setBatchTemplates([]);
      });
    return () => {
      active = false;
    };
  }, [activeBatch, activeItems]);

  useEffect(() => {
    if (!previewQrId || !batchTemplateId) {
      setPreviewObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    setLoadingPreview(true);

    fetchAuthorizedText(
      `/api/qr-codes/${previewQrId}/preview.svg?templateId=${batchTemplateId}`
    )
      .then((svgText) => {
        if (!active) return;
        const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
        createdUrl = URL.createObjectURL(blob);
        setPreviewObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return createdUrl;
        });
        animateTemplateSwap(batchSpecimenRef.current);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to render template preview.');
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [previewQrId, batchTemplateId]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    const safeQty = Math.min(100, Math.max(1, Math.trunc(Number(quantity) || 1)));
    setGenerating(true);
    setError(null);
    setNotice(null);

    try {
      const res = await apiFetch<BatchGenerateResponse>('/api/batches/generate', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          name: name.trim(),
          category,
          platform: category === 'social_media' ? platform : null,
          quantity: safeQty,
          templateId: selectedTemplateId,
          hubMode,
          businessName: businessName.trim() || null,
          destinationUrl: destinationUrl.trim() || null,
        }),
      });

      setActiveBatch(res.batch);
      setActiveItems(res.items);
      setPreviewQrId(res.items[0]?.qrCode.id ?? null);
      setBatchTemplateId(res.items[0]?.qrCode.templateId ?? selectedTemplateId);
      setName('');
      setDestinationUrl('');
      setNotice(
        `Generated ${res.items.length} unique dynamic QR code${res.items.length === 1 ? '' : 's'} in batch ${res.batch.batchCode}.`
      );
      loadBatches();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate QR codes.');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenBatch = async (batchId: number) => {
    setError(null);
    setNotice(null);
    try {
      const detail = await apiFetch<BatchDetailResponse>(`/api/batches/${batchId}`, {
        requireAuth: true,
      });
      setActiveBatch(detail.batch);
      setActiveItems(detail.items.map((qrCode) => ({ qrCode, oneTimeActivationSecret: null })));
      setPreviewQrId(detail.items[0]?.id ?? null);
      setBatchTemplateId(detail.items[0]?.templateId ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open batch.');
    }
  };

  const handlePlaceAllIntoTemplate = async (templateId: number) => {
    if (!activeBatch) return;
    setBatchTemplateId(templateId);
    setApplyingTemplate(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ updatedCount: number; template: QrTemplateDto }>(
        `/api/batches/${activeBatch.id}/template`,
        {
          method: 'PATCH',
          requireAuth: true,
          body: JSON.stringify({ templateId }),
        }
      );
      setActiveItems((prev) =>
        prev.map((item) => ({
          ...item,
          qrCode: { ...item.qrCode, templateId },
        }))
      );
      setNotice(
        `Placed all ${res.updatedCount} generated QR codes into "${res.template.name}".`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply print template.');
    } finally {
      setApplyingTemplate(false);
    }
  };

  const handleDownload = async (key: string, url: string, filename: string) => {
    setDownloadingKey(key);
    setError(null);
    try {
      await downloadAuthorizedFile(url, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const secretItems = activeItems.filter(
    (item): item is { qrCode: QrCodeDto; oneTimeActivationSecret: string } =>
      Boolean(item.oneTimeActivationSecret)
  );
  const selectedBatchTemplate =
    batchTemplates.find((t) => t.id === batchTemplateId) ?? null;
  const previewQr =
    activeItems.find((item) => item.qrCode.id === previewQrId)?.qrCode ?? null;
  const tplQuery = batchTemplateId ? `?templateId=${batchTemplateId}` : '';

  return (
    <WorkspaceShell mode="customer" breadcrumb="Dashboard / Dynamic QR Code Generator">
      <div ref={pageRef} className="space-y-6">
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

        {/* Generator Form */}
        <section data-animate="panel" className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-white/[0.10]">
            <div>
              <h1 className="text-lg font-bold text-white">Dynamic QR Code Generator</h1>
              <p className="text-xs text-white/60 mt-1">
                Enter a quantity to mint unique permanent /q/[code] QR codes, place all codes into a print template, and export them together.
              </p>
            </div>
            <div className="text-xs font-mono text-white/55 tabular-nums">
              1–100 unique codes per batch
            </div>
          </div>

          <form onSubmit={handleGenerate} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4">
              <label htmlFor="gen-name" className="block text-xs font-medium text-white/75 mb-1.5">
                Set / Campaign Name
              </label>
              <input
                id="gen-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Patio Table Tents"
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="gen-cat" className="block text-xs font-medium text-white/75 mb-1.5">
                QR Category
              </label>
              <select
                id="gen-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as QrCategory)}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              >
                {QR_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-[#141418] text-white">
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="gen-qty" className="block text-xs font-medium text-white/75 mb-1.5">
                Quantity (1–100)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="gen-qty"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-24 px-3 py-2 text-sm font-mono tabular-nums bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                />
                <div className="flex items-center gap-1">
                  {[5, 10, 25, 50].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setQuantity(preset)}
                      className={`px-2 py-1.5 text-xs font-mono tabular-nums rounded-lg border transition-colors whitespace-nowrap ${
                        quantity === preset
                          ? 'bg-[#68EF3F] text-[#0B0B0C] border-[#68EF3F] font-semibold'
                          : 'bg-white/[0.06] text-white/75 border-white/[0.14] hover:bg-white/[0.12]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {category === 'social_media' ? (
              <div className="md:col-span-2">
                <label htmlFor="gen-plat" className="block text-xs font-medium text-white/75 mb-1.5">
                  Platform
                </label>
                <select
                  id="gen-plat"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                >
                  {SOCIAL_PLATFORMS.map((p) => (
                    <option key={p} value={p} className="bg-[#141418] text-white">
                      {PLATFORM_LABELS[p]}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="md:col-span-2">
                <label htmlFor="gen-biz" className="block text-xs font-medium text-white/75 mb-1.5">
                  Business Label
                </label>
                <input
                  id="gen-biz"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                />
              </div>
            )}

            {category === 'social_media' && (
              <div className="md:col-span-4">
                <label htmlFor="gen-biz-social" className="block text-xs font-medium text-white/75 mb-1.5">
                  Business / Print Label (optional)
                </label>
                <input
                  id="gen-biz-social"
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Printed on template header"
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                />
              </div>
            )}

            <div className={category === 'social_media' ? 'md:col-span-4' : 'md:col-span-6'}>
              <label htmlFor="gen-tpl" className="block text-xs font-medium text-white/75 mb-1.5">
                Print Template Placement
              </label>
              <select
                id="gen-tpl"
                disabled={loadingTemplates}
                value={selectedTemplateId ?? ''}
                onChange={(e) => setSelectedTemplateId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#141418] text-white">
                    {t.name} ({t.widthMm}×{t.heightMm}mm)
                  </option>
                ))}
              </select>
            </div>

            <div className={category === 'social_media' ? 'md:col-span-4' : 'md:col-span-6'}>
              <label htmlFor="gen-url" className="block text-xs font-medium text-white/75 mb-1.5">
                Initial Destination URL (optional — leave blank to configure each later)
              </label>
              <input
                id="gen-url"
                type="url"
                value={destinationUrl}
                onChange={(e) => setDestinationUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              />
            </div>

            <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-2">
              <label className="inline-flex items-center gap-2 text-xs text-white/75 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hubMode}
                  onChange={(e) => setHubMode(e.target.checked)}
                  className="rounded border-white/30 bg-black text-[#68EF3F] focus:ring-[#68EF3F]"
                />
                <span>
                  Smart Hub Mode (multi-link business hub + AI Review Assistant)
                </span>
              </label>
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl whitespace-nowrap"
              >
                {generating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  Generate {Math.min(100, Math.max(1, Math.trunc(Number(quantity) || 1)))} Dynamic QR Codes
                </span>
              </button>
            </div>
          </form>
        </section>

        {/* Active Batch Print Placement & Combined Export Workspace */}
        {activeBatch && (
          <section
            ref={batchStudioRef}
            data-animate="panel"
            className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-white/[0.10]">
              <div>
                <div className="text-xs font-mono text-white/55">
                  {activeBatch.batchCode} · {CATEGORY_LABELS[activeBatch.category]} ·{' '}
                  {activeItems.length} codes
                </div>
                <h2 className="text-base font-semibold text-white mt-1">
                  {activeBatch.name} — Print Template Placement & Export
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {previewQr && (
                  <a
                    href="#print-cards"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#236B4E] hover:bg-[#2c7f5e] rounded-xl whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print White &amp; Black Cards</span>
                  </a>
                )}

                <button
                  type="button"
                  disabled={!batchTemplateId || downloadingKey !== null}
                  onClick={() =>
                    handleDownload(
                      `a4-${activeBatch.id}`,
                      `/api/batches/${activeBatch.id}/export-a4.pdf${tplQuery}`,
                      `batch-${activeBatch.batchCode}-a4-sheet.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl whitespace-nowrap"
                >
                  {downloadingKey === `a4-${activeBatch.id}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Grid2x2 className="w-3.5 h-3.5" />
                  )}
                  <span>Export Combined A4 PDF</span>
                </button>

                <button
                  type="button"
                  disabled={!batchTemplateId || downloadingKey !== null}
                  onClick={() =>
                    handleDownload(
                      `zip-${activeBatch.id}`,
                      `/api/batches/${activeBatch.id}/export.zip${tplQuery}`,
                      `batch-${activeBatch.batchCode}.zip`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#2E43FF] hover:bg-[#3d50ff] disabled:opacity-50 rounded-xl whitespace-nowrap"
                >
                  {downloadingKey === `zip-${activeBatch.id}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Export All (ZIP)</span>
                </button>

                {secretItems.length > 0 && (
                  <button
                    type="button"
                    disabled={downloadingKey !== null}
                    onClick={async () => {
                      setDownloadingKey(`inserts-${activeBatch.id}`);
                      setError(null);
                      try {
                        await postAuthorizedDownload(
                          '/api/batches/insert-sheet.pdf',
                          {
                            batchCode: activeBatch.batchCode,
                            items: secretItems.map((i) => ({
                              publicCode: i.qrCode.publicCode,
                              oneTimeActivationSecret: i.oneTimeActivationSecret,
                            })),
                          },
                          `batch-${activeBatch.batchCode}-activation-inserts.pdf`
                        );
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Unable to export insert PDF.'
                        );
                      } finally {
                        setDownloadingKey(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FFB37A] bg-[#1E140E] border border-[#FFB37A]/35 hover:bg-[#291b12] disabled:opacity-50 rounded-xl whitespace-nowrap"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>Print Activation Inserts PDF</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={() =>
                    handleDownload(
                      `csv-${activeBatch.id}`,
                      `/api/batches/${activeBatch.id}/inventory.csv`,
                      `batch-${activeBatch.batchCode}-inventory.csv`
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] disabled:opacity-50 rounded-xl whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Inventory CSV</span>
                </button>
              </div>
            </div>

            {/* Template Switcher + Live Specimen Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-white/75">
                    Place All {activeItems.length} Codes Into Print Template
                  </span>
                  {applyingTemplate && (
                    <span className="text-xs text-white/55 inline-flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin text-[#68EF3F]" />
                      Updating batch
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {batchTemplates.map((tpl) => {
                    const selected = tpl.id === batchTemplateId;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        data-animate="template-option"
                        onClick={() => handlePlaceAllIntoTemplate(tpl.id)}
                        className={`w-full text-left px-4 py-3 rounded-2xl border transition-colors ${
                          selected
                            ? 'border-[#68EF3F] bg-[#0B1A09]'
                            : 'border-white/[0.12] bg-[#141418] hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm font-medium ${selected ? 'text-[#68EF3F]' : 'text-white'}`}>
                            {tpl.name}
                          </span>
                          <span className="text-xs font-mono text-white/55 tabular-nums shrink-0">
                            {tpl.widthMm}×{tpl.heightMm}mm
                          </span>
                        </div>
                        <p className="text-xs text-white/55 mt-1">{tpl.description}</p>
                      </button>
                    );
                  })}
                </div>

                {selectedBatchTemplate && (
                  <div className="text-xs text-white/55 pt-2 font-mono tabular-nums">
                    Active Layout: {selectedBatchTemplate.widthMm} × {selectedBatchTemplate.heightMm}{' '}
                    mm · QR {selectedBatchTemplate.qrSizeMm} mm ·{' '}
                    {selectedBatchTemplate.hasBleedMarks ? '3 mm bleed + crop marks' : 'Trim-edge ready'}
                  </div>
                )}
              </div>

              <div
                data-animate="template-preview"
                className="lg:col-span-7 bg-[#141418] border border-white/[0.12] rounded-2xl p-6 flex flex-col items-center justify-center min-h-[340px]"
              >
                {loadingPreview ? (
                  <div className="flex flex-col items-center gap-2 text-white/60 text-sm">
                    <Loader2 className="w-5 h-5 animate-spin text-[#68EF3F]" />
                    <span>Rendering template specimen…</span>
                  </div>
                ) : previewObjectUrl && previewQr ? (
                  <div ref={batchSpecimenRef} className="w-full flex flex-col items-center gap-3">
                    <img
                      src={previewObjectUrl}
                      alt={`Template preview for ${previewQr.publicCode}`}
                      referrerPolicy="no-referrer"
                      className="max-h-[320px] w-auto shadow-sm bg-white border border-white/20 rounded-sm"
                    />
                    <div className="flex items-center gap-2 text-xs text-white/65">
                      <Printer className="w-3.5 h-3.5 text-white/50" aria-hidden="true" />
                      <span>
                        Previewing <span className="font-mono font-semibold text-white">{previewQr.publicCode}</span> · Select any row below to inspect
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-sm text-white/50">Select a print template to preview.</div>
                )}
              </div>
            </div>

            {/* White & Black Print Card Preview with Replaced Dynamic QR */}
            {previewQr && (
              <ReviewPrintCardsPanel
                qrCode={previewQr}
                batchItems={activeItems.map((item) => item.qrCode)}
                onSelectQrCode={setPreviewQrId}
              />
            )}

            {/* Generated Codes Table */}
            <div className="border border-white/[0.12] rounded-2xl overflow-hidden bg-[#141418]">
              <div className="px-4 py-3 bg-white/[0.04] border-b border-white/[0.10] flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Generated QR Codes ({activeItems.length})
                </span>
                <span className="text-xs text-white/55">
                  Click any code to preview its print placement
                </span>
              </div>
              <div className="max-h-80 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.10] bg-[#0D0D10] text-xs font-medium text-white/55">
                      <th className="py-2.5 px-4">#</th>
                      <th className="py-2.5 px-4">Public Code</th>
                      <th className="py-2.5 px-4">Permanent URL</th>
                      <th className="py-2.5 px-4">Status</th>
                      {secretItems.length > 0 && <th className="py-2.5 px-4">One-Time Activation Code</th>}
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.08] text-xs">
                    {activeItems.map((item, idx) => {
                      const isPreviewing = item.qrCode.id === previewQrId;
                      return (
                        <tr
                          key={item.qrCode.id}
                          className={isPreviewing ? 'bg-[#68EF3F]/10' : 'hover:bg-white/[0.04]'}
                        >
                          <td className="py-2.5 px-4 font-mono text-white/50 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-4 font-mono font-semibold text-white tabular-nums">
                            <button
                              type="button"
                              onClick={() => setPreviewQrId(item.qrCode.id)}
                              className="text-[#68EF3F] hover:underline font-mono"
                            >
                              {item.qrCode.publicCode}
                            </button>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-white/65">
                            /q/{item.qrCode.publicCode}
                          </td>
                          <td className="py-2.5 px-4">
                            <StatusText status={item.qrCode.status} />
                          </td>
                          {secretItems.length > 0 && (
                            <td className="py-2.5 px-4 font-mono text-white select-all">
                              {item.oneTimeActivationSecret ?? '—'}
                            </td>
                          )}
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <Link
                                to={`/dashboard/qr-codes/${item.qrCode.id}`}
                                className="text-[#68EF3F] hover:underline font-medium"
                              >
                                Manage
                              </Link>
                              <a
                                href={`/q/${encodeURIComponent(item.qrCode.publicCode)}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Open /q/${item.qrCode.publicCode}`}
                                className="text-white/45 hover:text-white"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* Saved Batch History */}
        <section data-animate="panel" className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.10] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Your Generated Batches</h2>
            <span className="text-xs font-mono text-white/55 tabular-nums">
              {batches.length} total
            </span>
          </div>

          {loadingBatches ? (
            <div className="p-8 flex items-center justify-center gap-2 text-sm text-white/60">
              <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
              <span>Loading generated batches…</span>
            </div>
          ) : batches.length === 0 ? (
            <div className="p-10 text-center">
              <QrCode className="w-8 h-8 text-white/35 mx-auto" aria-hidden="true" />
              <div className="text-sm font-medium text-white mt-3">No batches generated yet</div>
              <p className="text-xs text-white/55 mt-1">
                Use the Dynamic QR Code Generator above to mint multiple unique codes and export them in one print package.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.10] bg-white/[0.04] text-xs font-medium text-white/55">
                    <th className="py-3 px-4">Batch Code</th>
                    <th className="py-3 px-4">Campaign / Set Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Quantity</th>
                    <th className="py-3 px-4 text-right">Created</th>
                    <th className="py-3 px-4 text-right">Print & Export</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08] text-xs">
                  {batches.map((b) => (
                    <tr key={b.id} className="hover:bg-white/[0.04]">
                      <td className="py-3 px-4 font-mono font-semibold text-white tabular-nums">
                        {b.batchCode}
                      </td>
                      <td className="py-3 px-4 font-medium text-white">{b.name}</td>
                      <td className="py-3 px-4 text-white/75">{CATEGORY_LABELS[b.category]}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-white">
                        {b.quantityCreated}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-white/50">
                        {new Date(b.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenBatch(b.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Open in Studio</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingKey !== null}
                            onClick={() =>
                              handleDownload(
                                `hist-a4-${b.id}`,
                                `/api/batches/${b.id}/export-a4.pdf`,
                                `batch-${b.batchCode}-a4-sheet.pdf`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl whitespace-nowrap"
                          >
                            <Grid2x2 className="w-3 h-3" />
                            <span>A4 PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloadingKey !== null}
                            onClick={() =>
                              handleDownload(
                                `hist-zip-${b.id}`,
                                `/api/batches/${b.id}/export.zip`,
                                `batch-${b.batchCode}.zip`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#2E43FF] hover:bg-[#3d50ff] rounded-xl whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            <span>ZIP</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </WorkspaceShell>
  );
}
