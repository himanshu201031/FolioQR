import { ArrowLeft, Check, Copy, ExternalLink, Loader2, Lock, Send } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QrPrintStudio } from '../../components/QrPrintStudio.tsx';
import { StatusText } from '../../components/StatusText.tsx';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  CATEGORY_LABELS,
  PLATFORM_LABELS,
  SOCIAL_PLATFORMS,
  type SocialPlatform,
} from '../../lib/validation/qr.ts';
import type { ChangeRequestDto, QrDetailResponse } from '../../types/domain.ts';

export function CustomerQrDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<QrDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [changeRequests, setChangeRequests] = useState<ChangeRequestDto[]>([]);
  const [requestedUrl, setRequestedUrl] = useState('');
  const [requestedPlatform, setRequestedPlatform] = useState<SocialPlatform>('instagram');
  const [changeReason, setChangeReason] = useState('');
  const [submittingChange, setSubmittingChange] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);
  const [changeNotice, setChangeNotice] = useState<string | null>(null);

  const loadDetail = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      apiFetch<QrDetailResponse>(`/api/qr-codes/${encodeURIComponent(id)}`, { requireAuth: true }),
      apiFetch<{ requests: ChangeRequestDto[] }>(
        `/api/qr-codes/${encodeURIComponent(id)}/change-requests`,
        { requireAuth: true }
      ).catch(() => ({ requests: [] })),
    ])
      .then(([res, reqRes]) => {
        setDetail(res);
        setChangeRequests(reqRes.requests);
        if (res.qrCode.platform) setRequestedPlatform(res.qrCode.platform);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load QR details.'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSubmitChangeRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSubmittingChange(true);
    setChangeError(null);
    setChangeNotice(null);
    try {
      await apiFetch(`/api/qr-codes/${detail.qrCode.id}/change-requests`, {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          requestedUrl: requestedUrl.trim(),
          requestedPlatform:
            detail.qrCode.category === 'social_media' ? requestedPlatform : null,
          reason: changeReason.trim(),
        }),
      });
      setRequestedUrl('');
      setChangeReason('');
      setChangeNotice('Destination change request submitted for Super Admin review.');
      loadDetail();
    } catch (err) {
      setChangeError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSubmittingChange(false);
    }
  };

  const handleCopyPermanentUrl = async () => {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(detail.permanentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <WorkspaceShell
      mode="customer"
      breadcrumb={`Dashboard / QR Codes / ${detail?.qrCode.publicCode ?? id}`}
      action={
        <Link
          to="/dashboard/qr-codes"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to List</span>
        </Link>
      }
    >
      {loading ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading QR details…</span>
        </div>
      ) : error || !detail ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <div className="text-sm font-medium text-[#FF77B4]">{error ?? 'QR code not found.'}</div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Core Summary Card */}
          <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-white/[0.10]">
              <div>
                <div className="text-xs text-white/55 font-mono">
                  {CATEGORY_LABELS[detail.qrCode.category]}
                  {detail.qrCode.platform ? ` · ${PLATFORM_LABELS[detail.qrCode.platform]}` : ''}
                </div>
                <h1 className="text-xl font-bold text-white mt-1 font-mono tabular-nums">
                  {detail.qrCode.publicCode}
                </h1>
                {(detail.qrCode.businessName || detail.qrCode.destinationLabel) && (
                  <p className="text-sm text-white/65 mt-1">
                    {[detail.qrCode.businessName, detail.qrCode.destinationLabel]
                      .filter(Boolean)
                      .join(' — ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-4">
                <StatusText status={detail.qrCode.status} />
                <div className="text-xs font-mono text-white/65 tabular-nums">
                  {detail.qrCode.scanCount} scans
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <div className="text-xs font-medium text-white/75">Permanent Scan URL</div>
                <div className="mt-1.5 flex items-center gap-2 bg-[#141418] border border-white/[0.12] rounded-2xl px-3 py-2.5">
                  <code className="text-xs font-mono text-white truncate flex-1">
                    {detail.permanentUrl}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyPermanentUrl}
                    className="inline-flex items-center gap-1 text-xs font-medium text-white/80 hover:text-white px-2.5 py-1 rounded-lg bg-white/[0.08] border border-white/[0.14] shrink-0"
                  >
                    {copied ? <Check className="w-3 h-3 text-[#58B58C]" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={`/q/${encodeURIComponent(detail.qrCode.publicCode)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#68EF3F] hover:underline shrink-0"
                  >
                    <span>Test</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-white/75">Destination URL</div>
                {detail.qrCode.status === 'unconfigured' ? (
                  <div className="mt-1.5 bg-[#1E140E] border border-[#FFB37A]/35 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3">
                    <span className="text-xs text-[#FFB37A]">
                      This QR code has not been configured yet.
                    </span>
                    <Link
                      to={`/activate/${encodeURIComponent(detail.qrCode.publicCode)}`}
                      className="px-3 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap shrink-0"
                    >
                      Configure Once
                    </Link>
                  </div>
                ) : (
                  <div className="mt-1.5 space-y-1.5">
                    <div className="bg-[#141418] border border-white/[0.12] rounded-2xl px-3 py-2.5 text-xs font-mono text-white break-all">
                      {detail.qrCode.destinationUrl}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-white/55">
                      <Lock className="w-3.5 h-3.5 text-white/45 shrink-0" aria-hidden="true" />
                      <span>Destination locked. Contact the administrator for changes.</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Ready-to-Print Studio */}
          <QrPrintStudio
            qrCode={detail.qrCode}
            onTemplateSaved={(updated) =>
              setDetail((prev) => (prev ? { ...prev, qrCode: updated } : prev))
            }
          />

          {/* Request Destination Change (for locked QR codes) */}
          {detail.qrCode.status !== 'unconfigured' && (
            <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-5">
              <div className="pb-4 border-b border-white/[0.10]">
                <h2 className="text-base font-semibold text-white">
                  Request Destination Change
                </h2>
                <p className="text-xs text-white/60 mt-1">
                  Locked destinations can only be updated by the Super Admin. Submit a change request below for review and audit logging.
                </p>
              </div>

              <form onSubmit={handleSubmitChangeRequest} className="space-y-4">
                {changeError && (
                  <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-3.5 py-2.5">
                    {changeError}
                  </div>
                )}
                {changeNotice && (
                  <div className="text-sm text-[#58B58C] bg-[#0F241B] border border-[#58B58C]/35 rounded-2xl px-3.5 py-2.5">
                    {changeNotice}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {detail.qrCode.category === 'social_media' && (
                    <div>
                      <label
                        htmlFor="req-platform"
                        className="block text-xs font-medium text-white/75 mb-1.5"
                      >
                        Requested Platform
                      </label>
                      <select
                        id="req-platform"
                        value={requestedPlatform}
                        onChange={(e) => setRequestedPlatform(e.target.value as SocialPlatform)}
                        className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                      >
                        {SOCIAL_PLATFORMS.map((p) => (
                          <option key={p} value={p} className="bg-[#141418] text-white">
                            {PLATFORM_LABELS[p]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className={detail.qrCode.category === 'social_media' ? '' : 'md:col-span-2'}>
                    <label
                      htmlFor="req-url"
                      className="block text-xs font-medium text-white/75 mb-1.5"
                    >
                      New HTTPS Destination URL
                    </label>
                    <input
                      id="req-url"
                      type="url"
                      required
                      value={requestedUrl}
                      onChange={(e) => setRequestedUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="req-reason"
                    className="block text-xs font-medium text-white/75 mb-1.5"
                  >
                    Reason for Change
                  </label>
                  <input
                    id="req-reason"
                    type="text"
                    required
                    minLength={5}
                    value={changeReason}
                    onChange={(e) => setChangeReason(e.target.value)}
                    placeholder="e.g., Updated seasonal menu PDF link"
                    className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingChange}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                >
                  {submittingChange ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Submit Change Request</span>
                </button>
              </form>

              {changeRequests.length > 0 && (
                <div className="pt-4 border-t border-white/[0.10] space-y-2">
                  <div className="text-xs font-medium text-white/75">Submitted Requests</div>
                  <div className="divide-y divide-white/[0.08] border border-white/[0.10] rounded-2xl bg-[#141418] overflow-hidden">
                    {changeRequests.map((reqItem) => (
                      <div
                        key={reqItem.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-white truncate">
                            {reqItem.requestedUrl}
                          </div>
                          <div className="text-white/55 mt-0.5">{reqItem.reason}</div>
                          {reqItem.adminNote && (
                            <div className="text-white/65 mt-0.5">
                              Admin note: {reqItem.adminNote}
                            </div>
                          )}
                        </div>
                        <div className="font-medium capitalize shrink-0">
                          <span
                            className={
                              reqItem.status === 'approved'
                                ? 'text-[#58B58C]'
                                : reqItem.status === 'rejected'
                                  ? 'text-[#FF77B4]'
                                  : 'text-[#FFB37A]'
                            }
                          >
                            {reqItem.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
}
