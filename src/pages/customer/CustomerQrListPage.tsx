import { ExternalLink, Layers, Loader2, Plus, Printer, QrCode, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ActivationSecretBanner } from '../../components/ActivationSecretBanner.tsx';
import { QrCreateModal } from '../../components/QrCreateModal.tsx';
import { QrStatusFilterBar, type QrStatusCounts } from '../../components/QrStatusFilterBar.tsx';
import { QrStatusIndicator } from '../../components/QrStatusIndicator.tsx';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  CATEGORY_LABELS,
  QR_CATEGORIES,
  type QrCategory,
  type QrStatusFilter,
} from '../../lib/validation/qr.ts';
import type { QrCodeDto } from '../../types/domain.ts';

export function CustomerQrListPage() {
  const [items, setItems] = useState<QrCodeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<QrCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<QrStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<{
    publicCode: string;
    secret: string;
  } | null>(null);
  const [recentCreatedQr, setRecentCreatedQr] = useState<{ id: number; publicCode: string } | null>(
    null
  );

  const loadList = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (categoryFilter !== 'all') params.set('category', categoryFilter);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString() ? `?${params.toString()}` : '';

    apiFetch<{ qrCodes: QrCodeDto[] }>(`/api/qr-codes${qs}`, { requireAuth: true })
      .then((res) => setItems(res.qrCodes))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load QR codes.'))
      .finally(() => setLoading(false));
  }, [categoryFilter, search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const statusCounts = useMemo<QrStatusCounts>(() => {
    let active = 0;
    let inactive = 0;
    let archived = 0;
    for (const qr of items) {
      if (qr.status === 'active') active += 1;
      else if (qr.status === 'archived') archived += 1;
      else inactive += 1;
    }
    return {
      all: items.length,
      active,
      inactive,
      archived,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return items;
    if (statusFilter === 'active') return items.filter((qr) => qr.status === 'active');
    if (statusFilter === 'archived') return items.filter((qr) => qr.status === 'archived');
    return items.filter((qr) => qr.status === 'unconfigured' || qr.status === 'disabled');
  }, [items, statusFilter]);

  const hasActiveFilters =
    categoryFilter !== 'all' || statusFilter !== 'all' || search.trim().length > 0;

  return (
    <WorkspaceShell
      mode="customer"
      breadcrumb="Dashboard / My QR Codes"
      action={
        <div className="flex items-center gap-2">
          <Link
            to="/dashboard/generator"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bulk Generator</span>
          </Link>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Create QR Code</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {revealedSecret && (
          <ActivationSecretBanner
            publicCode={revealedSecret.publicCode}
            activationSecret={revealedSecret.secret}
            onDismiss={() => setRevealedSecret(null)}
          />
        )}

        {recentCreatedQr && (
          <div className="bg-[#0F241B] border border-[#58B58C]/35 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-white/80">
              Dynamic QR code{' '}
              <span className="font-mono font-semibold text-white">
                {recentCreatedQr.publicCode}
              </span>{' '}
              is ready for printing on the White and Black cards.
            </div>
            <div className="flex items-center gap-2">
              <Link
                to={`/dashboard/qr-codes/${recentCreatedQr.id}#print-cards`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Go to Print Cards</span>
              </Link>
              <button
                type="button"
                onClick={() => setRecentCreatedQr(null)}
                className="px-2.5 py-1.5 text-xs text-white/60 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Category, Status Toggle & Search Bar */}
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-white/[0.06] border border-white/[0.08] rounded-xl">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  categoryFilter === 'all'
                    ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                All Types
              </button>
              {QR_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code or URL…"
                aria-label="Search QR codes"
                className="pl-8 pr-3 py-1.5 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <QrStatusFilterBar
              value={statusFilter}
              onChange={setStatusFilter}
              counts={loading ? undefined : statusCounts}
            />
            <div className="text-xs text-white/55 tabular-nums">
              Showing <span className="font-semibold text-white">{filteredItems.length}</span> of{' '}
              <span className="font-semibold text-white">{items.length}</span> codes
            </div>
          </div>
        </div>

        {error && (
          <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-3">
            {error}
          </div>
        )}

        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
          {loading ? (
            <div className="p-10 flex items-center justify-center text-sm text-white/60 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
              <span>Loading QR codes…</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-10 text-center">
              <QrCode className="w-8 h-8 text-white/35 mx-auto" aria-hidden="true" />
              <div className="text-sm font-medium text-white mt-3">No matching QR codes</div>
              <p className="text-xs text-white/55 mt-1">
                {hasActiveFilters
                  ? 'No QR codes match the selected status or search filter.'
                  : 'Create a new QR code to get started.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('all');
                    setStatusFilter('all');
                    setSearch('');
                  }}
                  className="mt-4 inline-flex items-center px-3.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl transition-colors"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.10] bg-white/[0.04] text-xs font-medium text-white/55">
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Label / Destination</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Scans</th>
                    <th className="py-3 px-4 text-right">Created</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08] text-sm">
                  {filteredItems.map((qr) => (
                    <tr key={qr.id} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-white tabular-nums">
                        {qr.publicCode}
                      </td>
                      <td className="py-3 px-4 text-xs text-white/75 whitespace-nowrap">
                        {CATEGORY_LABELS[qr.category]}
                        {qr.platform ? ` · ${qr.platform}` : ''}
                      </td>
                      <td className="py-3 px-4 max-w-xs truncate">
                        <div className="text-xs font-medium text-white truncate">
                          {qr.businessName || qr.destinationLabel || '—'}
                        </div>
                        <div className="text-xs font-mono text-white/50 truncate">
                          {qr.destinationUrl || 'Awaiting first-time setup'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <QrStatusIndicator status={qr.status} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-white/80 tabular-nums">
                        {qr.scanCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-white/50 tabular-nums whitespace-nowrap">
                        {new Date(qr.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <Link
                            to={`/dashboard/qr-codes/${qr.id}`}
                            className="text-xs font-medium text-[#68EF3F] hover:underline"
                          >
                            Manage & Print
                          </Link>
                          <a
                            href={`/q/${encodeURIComponent(qr.publicCode)}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Open /q/${qr.publicCode}`}
                            className="text-white/45 hover:text-white"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <QrCreateModal
        open={createOpen}
        isAdmin={false}
        onClose={() => setCreateOpen(false)}
        onCreated={({ qrCode, oneTimeActivationSecret }) => {
          setRecentCreatedQr({ id: qrCode.id, publicCode: qrCode.publicCode });
          if (oneTimeActivationSecret) {
            setRevealedSecret({
              publicCode: qrCode.publicCode,
              secret: oneTimeActivationSecret,
            });
          }
          loadList();
        }}
      />
    </WorkspaceShell>
  );
}
