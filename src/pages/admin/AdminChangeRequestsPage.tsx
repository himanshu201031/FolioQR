import { Check, Loader2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch } from '../../lib/api.ts';
import { CATEGORY_LABELS, type ChangeRequestStatus } from '../../lib/validation/qr.ts';
import type { ChangeRequestDto } from '../../types/domain.ts';

export function AdminChangeRequestsPage() {
  const [requests, setRequests] = useState<ChangeRequestDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<ChangeRequestStatus | 'all'>('pending');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<number, string>>({});
  const [processingId, setProcessingId] = useState<number | null>(null);

  const loadRequests = useCallback(() => {
    setLoading(true);
    setError(null);
    const qs = statusFilter === 'all' ? '' : `?status=${statusFilter}`;
    apiFetch<{ requests: ChangeRequestDto[] }>(`/api/admin/change-requests${qs}`, {
      requireAuth: true,
    })
      .then((res) => setRequests(res.requests))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load change requests.'))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleReview = async (id: number, decision: 'approved' | 'rejected') => {
    setProcessingId(id);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/change-requests/${id}/review`, {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          decision,
          adminNote: notesById[id]?.trim() || undefined,
        }),
      });
      setNotice(
        decision === 'approved'
          ? 'Change request approved, destination updated, and audit log recorded.'
          : 'Change request rejected.'
      );
      loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process review.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <WorkspaceShell mode="admin" breadcrumb="Admin / Destination Change Requests">
      <div className="space-y-5">
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-white">
              Customer Destination Change Queue
            </h1>
            <p className="text-xs text-white/60 mt-0.5">
              Customers cannot edit locked destinations directly. Approving a request updates the QR and logs the change.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-white/[0.06] border border-white/[0.08] rounded-xl">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-2.5">
            {error}
          </div>
        )}
        {notice && (
          <div className="text-sm text-[#58B58C] bg-[#0F241B] border border-[#58B58C]/35 rounded-2xl px-4 py-2.5">
            {notice}
          </div>
        )}

        {loading ? (
          <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-10 flex items-center justify-center gap-2 text-sm text-white/60">
            <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
            <span>Loading requests…</span>
          </div>
        ) : requests.length === 0 ? (
          <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-10 text-center text-sm text-white/55">
            No {statusFilter === 'all' ? '' : statusFilter} destination change requests.
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((reqItem) => (
              <article
                key={reqItem.id}
                className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-white/55 font-mono">
                      {reqItem.category ? CATEGORY_LABELS[reqItem.category] : 'QR'} ·{' '}
                      <Link
                        to={`/admin/qr-codes/${reqItem.qrCodeId}`}
                        className="text-[#68EF3F] hover:underline font-semibold"
                      >
                        {reqItem.publicCode ?? `#${reqItem.qrCodeId}`}
                      </Link>{' '}
                      · Requested by {reqItem.requesterEmail}
                    </div>
                    <div className="text-sm font-medium text-white mt-1">
                      Reason: {reqItem.reason}
                    </div>
                  </div>
                  <div className="text-xs font-mono text-white/55 tabular-nums">
                    {new Date(reqItem.createdAt).toLocaleString()} ·{' '}
                    <span
                      className={`font-semibold capitalize ${
                        reqItem.status === 'approved'
                          ? 'text-[#58B58C]'
                          : reqItem.status === 'rejected'
                            ? 'text-[#FF77B4]'
                            : 'text-[#FFB37A]'
                      }`}
                    >
                      {reqItem.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="bg-[#141418] border border-white/[0.10] rounded-2xl p-3">
                    <div className="text-white/55 font-medium">Current Destination</div>
                    <div className="font-mono text-white/75 mt-1 break-all">
                      {reqItem.currentDestinationUrl ?? '—'}
                    </div>
                  </div>
                  <div className="bg-[#11152D] border border-[#2E43FF]/40 rounded-2xl p-3">
                    <div className="text-[#A9B2FF] font-medium">Requested Destination</div>
                    <div className="font-mono text-white mt-1 break-all">
                      {reqItem.requestedUrl}
                    </div>
                  </div>
                </div>

                {reqItem.status === 'pending' ? (
                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-3">
                    <input
                      type="text"
                      value={notesById[reqItem.id] ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [reqItem.id]: e.target.value }))
                      }
                      placeholder="Optional admin note for audit log…"
                      aria-label={`Admin note for request ${reqItem.id}`}
                      className="flex-1 px-3 py-2 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={processingId === reqItem.id}
                        onClick={() => handleReview(reqItem.id, 'approved')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#236B4E] hover:bg-[#2c7f5e] disabled:opacity-50 rounded-xl whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve & Apply</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === reqItem.id}
                        onClick={() => handleReview(reqItem.id, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 hover:bg-[#331323] disabled:opacity-50 rounded-xl whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  reqItem.adminNote && (
                    <div className="text-xs text-white/60">
                      Admin note: <span className="text-white">{reqItem.adminNote}</span>
                    </div>
                  )
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
}
