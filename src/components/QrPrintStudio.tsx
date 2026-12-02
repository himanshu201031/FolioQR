import { Download, FileImage, FileText, Grid2x2, Loader2, Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { animateTemplateSwap, useTemplatePreviewEntrance } from '../lib/animations.ts';
import { apiFetch, downloadAuthorizedFile, fetchAuthorizedText } from '../lib/api.ts';
import type { QrCodeDto, QrTemplateDto } from '../types/domain.ts';
import { ReviewPrintCardsPanel } from './ReviewPrintCardsPanel.tsx';

export function QrPrintStudio(props: {
  qrCode: QrCodeDto;
  onTemplateSaved?: (updated: QrCodeDto) => void;
}) {
  const { qrCode, onTemplateSaved } = props;
  const [templates, setTemplates] = useState<QrTemplateDto[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(qrCode.templateId);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const studioRef = useRef<HTMLElement>(null);
  const specimenRef = useRef<HTMLDivElement>(null);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useTemplatePreviewEntrance(studioRef, [loadingTemplates, templates.length]);

  useEffect(() => {
    let active = true;
    setLoadingTemplates(true);
    apiFetch<{ templates: QrTemplateDto[] }>(
      `/api/public/templates?category=${encodeURIComponent(qrCode.category)}`
    )
      .then((res) => {
        if (!active) return;
        setTemplates(res.templates);
        if (!selectedTemplateId && res.templates.length > 0) {
          setSelectedTemplateId(res.templates[0].id);
        }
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
  }, [qrCode.category, selectedTemplateId]);

  useEffect(() => {
    if (!selectedTemplateId) return;
    let active = true;
    let createdUrl: string | null = null;
    setLoadingPreview(true);
    setError(null);

    fetchAuthorizedText(
      `/api/qr-codes/${qrCode.id}/preview.svg?templateId=${selectedTemplateId}`
    )
      .then((svgText) => {
        if (!active) return;
        const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
        createdUrl = URL.createObjectURL(blob);
        setPreviewObjectUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return createdUrl;
        });
        animateTemplateSwap(specimenRef.current);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to render print preview.');
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [qrCode.id, selectedTemplateId, qrCode.businessName, qrCode.destinationLabel]);

  const activeTemplate = templates.find((t) => t.id === selectedTemplateId) ?? null;

  const handleSelectTemplate = async (templateId: number) => {
    setSelectedTemplateId(templateId);
    setSavingTemplate(true);
    setStatusMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ qrCode: QrCodeDto }>(`/api/qr-codes/${qrCode.id}/template`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ templateId }),
      });
      onTemplateSaved?.(res.qrCode);
      setStatusMessage('Default print template updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save template choice.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleDownload = async (key: string, url: string, filename: string) => {
    setDownloadingKey(key);
    setError(null);
    try {
      await downloadAuthorizedFile(url, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const templateQuery = selectedTemplateId ? `?templateId=${selectedTemplateId}` : '';

  return (
    <div className="space-y-6">
      <ReviewPrintCardsPanel qrCode={qrCode} />

      <section ref={studioRef} className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-white/[0.10]">
          <div>
            <h2 className="text-base font-semibold text-white">Ready-to-Print Studio</h2>
            <p className="text-sm text-white/60 mt-1">
              Select a verified template to place your permanent QR code with enforced quiet zones and physical millimeter sizing.
            </p>
          </div>
          {activeTemplate && (
            <div className="text-xs text-white/65 font-mono tabular-nums text-right">
              <div>
                {activeTemplate.widthMm} × {activeTemplate.heightMm} mm · QR {activeTemplate.qrSizeMm} mm
              </div>
              <div className="text-white/45 mt-0.5">
                v{activeTemplate.version} · {activeTemplate.hasBleedMarks ? '3 mm bleed + crop marks' : 'Trim-edge ready'}
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mt-4 text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-2.5">
            {error}
          </div>
        )}
        {statusMessage && (
          <div className="mt-4 text-sm text-[#58B58C] bg-[#0F241B] border border-[#58B58C]/35 rounded-2xl px-4 py-2.5">
            {statusMessage}
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-white/75">Compatible Templates</span>
              {savingTemplate && (
                <span className="text-xs text-white/55 inline-flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin text-[#68EF3F]" />
                  Saving
                </span>
              )}
            </div>

            {loadingTemplates ? (
              <div className="space-y-2">
                <div className="h-16 bg-white/[0.06] rounded-2xl animate-pulse" />
                <div className="h-16 bg-white/[0.06] rounded-2xl animate-pulse" />
              </div>
            ) : templates.length === 0 ? (
              <div className="text-sm text-white/55 border border-white/[0.12] rounded-2xl p-4 bg-[#141418]">
                No published templates match this category yet.
              </div>
            ) : (
              <div className="space-y-2">
                {templates.map((tpl) => {
                  const selected = tpl.id === selectedTemplateId;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      data-animate="template-option"
                      onClick={() => handleSelectTemplate(tpl.id)}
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
            )}

            <div className="pt-4 border-t border-white/[0.10] space-y-2.5">
              <span className="block text-xs font-medium text-white/75">Export Print Assets</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!selectedTemplateId || downloadingKey !== null}
                  onClick={() =>
                    handleDownload(
                      'pdf',
                      `/api/qr-codes/${qrCode.id}/export.pdf${templateQuery}`,
                      `folioqr-${qrCode.publicCode}.pdf`
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  {downloadingKey === 'pdf' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileText className="w-3.5 h-3.5" />
                  )}
                  <span>Print-Ready PDF</span>
                </button>

                <button
                  type="button"
                  disabled={!selectedTemplateId || downloadingKey !== null}
                  onClick={() =>
                    handleDownload(
                      'a4',
                      `/api/qr-codes/${qrCode.id}/export-a4.pdf${templateQuery}`,
                      `folioqr-${qrCode.publicCode}-a4-sheet.pdf`
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#2E43FF] hover:bg-[#3d50ff] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  {downloadingKey === 'a4' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Grid2x2 className="w-3.5 h-3.5" />
                  )}
                  <span>A4 Multi-Up Sheet</span>
                </button>

                <button
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={() =>
                    handleDownload(
                      'png',
                      `/api/qr-codes/${qrCode.id}/qr.png`,
                      `qr-${qrCode.publicCode}.png`
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  {downloadingKey === 'png' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileImage className="w-3.5 h-3.5" />
                  )}
                  <span>High-Res QR PNG</span>
                </button>

                <button
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={() =>
                    handleDownload(
                      'svg',
                      `/api/qr-codes/${qrCode.id}/qr.svg`,
                      `qr-${qrCode.publicCode}.svg`
                    )
                  }
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  {downloadingKey === 'svg' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Vector QR SVG</span>
                </button>
              </div>
            </div>
          </div>

          <div
            data-animate="template-preview"
            className="lg:col-span-7 bg-[#141418] border border-white/[0.12] rounded-2xl p-6 flex flex-col items-center justify-center min-h-[380px]"
          >
            {loadingPreview ? (
              <div className="flex flex-col items-center gap-2 text-white/60 text-sm">
                <Loader2 className="w-5 h-5 animate-spin text-[#68EF3F]" />
                <span>Rendering print specimen…</span>
              </div>
            ) : previewObjectUrl ? (
              <div ref={specimenRef} className="w-full flex flex-col items-center gap-4">
                <img
                  src={previewObjectUrl}
                  alt={`Print template preview for ${qrCode.publicCode}`}
                  referrerPolicy="no-referrer"
                  className="max-h-[360px] w-auto shadow-sm bg-white border border-white/20 rounded-sm"
                />
                <div className="flex items-center gap-2 text-xs text-white/65">
                  <Printer className="w-3.5 h-3.5 text-white/50" aria-hidden="true" />
                  <span>
                    Actual print dimensions preserved in PDF export · 4-module quiet zone enforced
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-sm text-white/50">Select a template to preview.</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
