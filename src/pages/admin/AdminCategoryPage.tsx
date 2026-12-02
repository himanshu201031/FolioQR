import { ExternalLink, Loader2, Plus, QrCode, Search } from 'lucide-react';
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
  PLATFORM_LABELS,
  type QrCategory,
  type QrStatusFilter,
} from '../../lib/validation/qr.ts';
import type { QrCodeDto, UserProfileDto } from '../../types/domain.ts';

export function AdminCategoryPage(props: { category: QrCategory }) {
  const { category } = props;
  const [items, setItems] = useState<QrCodeDto[]>([]);
  const [users, setUsers] = useState<UserProfileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<QrStatusFilter>('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<{
    publicCode: string;
    secret: string;
  } | null>(null);

  const loadData = useCallback(() => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set('category', category);
    if (search.trim()) params.set('search', search.trim());

    Promise.all([
      apiFetch<{ qrCodes: QrCodeDto[] }>(`/api/qr-codes?${params.toString()}`, {
        requireAuth: true,
      }),
      apiFetch<{ users: UserProfileDto[] }>('/api/admin/users', { requireAuth: true }),
    ])
      .then(([qrRes, usersRes]) => {
        setItems(qrRes.qrCodes);
        setUsers(usersRes.users);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load QR codes.'))
      .finally(() => setLoading(false));
  }, [category, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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

  const userEmailByUid = new Map(users.map((u) => [u.uid, u.email]));

  return (
    <WorkspaceShell
      mode="admin"
      breadcrumb={`Admin / ${CATEGORY_LABELS[category]} QR Codes`}
      action={
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New {CATEGORY_LABELS[category]} QR</span>
        </button>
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

        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <QrStatusFilterBar
            value={statusFilter}
            onChange={setStatusFilter}
            counts={loading ? undefined : statusCounts}
          />

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-white/55 tabular-nums">
              {filteredItems.length} of {items.length} shown
            </span>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-white/40 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search code, business, or URL…"
                aria-label="Search category QR codes"
                className="pl-8 pr-3 py-1.5 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
              />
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
            <div className="p-10 flex items-center justify-center gap-2 text-sm text-white/60">
              <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
              <span>Loading {CATEGORY_LABELS[category]} QR codes…</span>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-10 text-center">
              <QrCode className="w-8 h-8 text-white/35 mx-auto" aria-hidden="true" />
              <div className="text-sm font-medium text-white mt-3">
                No {CATEGORY_LABELS[category]} QR codes found
              </div>
              <p className="text-xs text-white/55 mt-1">
                {statusFilter !== 'all' || search.trim()
                  ? 'Try switching status tabs or clearing your search query.'
                  : 'Create an individual code above or generate a batch under Batches & Export.'}
              </p>
              {(statusFilter !== 'all' || search.trim()) && (
                <button
                  type="button"
                  onClick={() => {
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
                    {category === 'social_media' && <th className="py-3 px-4">Platform</th>}
                    <th className="py-3 px-4">Business / Destination</th>
                    <th className="py-3 px-4">Assigned Owner</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Scans</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08] text-sm">
                  {filteredItems.map((qr) => (
                    <tr key={qr.id} className="hover:bg-white/[0.04] transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-white tabular-nums">
                        {qr.publicCode}
                      </td>
                      {category === 'social_media' && (
                        <td className="py-3 px-4 text-xs text-white/75 whitespace-nowrap">
                          {qr.platform ? PLATFORM_LABELS[qr.platform] : '—'}
                        </td>
                      )}
                      <td className="py-3 px-4 max-w-xs truncate">
                        <div className="text-xs font-medium text-white truncate">
                          {qr.businessName || qr.destinationLabel || '—'}
                        </div>
                        <div className="text-xs font-mono text-white/50 truncate">
                          {qr.destinationUrl || 'Unconfigured'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-white/60 truncate max-w-[180px]">
                        {qr.ownerUid ? userEmailByUid.get(qr.ownerUid) ?? qr.ownerUid : 'Unassigned'}
                      </td>
                      <td className="py-3 px-4">
                        <QrStatusIndicator status={qr.status} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-white/80 tabular-nums">
                        {qr.scanCount}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <Link
                            to={`/admin/qr-codes/${qr.id}`}
                            className="text-xs font-medium text-[#68EF3F] hover:underline"
                          >
                            Edit / Print
                          </Link>
                          <a
                            href={`/q/${encodeURIComponent(qr.publicCode)}`}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Test /q/${qr.publicCode}`}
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
        isAdmin={true}
        defaultCategory={category}
        users={users}
        onClose={() => setCreateOpen(false)}
        onCreated={({ qrCode, oneTimeActivationSecret }) => {
          if (oneTimeActivationSecret) {
            setRevealedSecret({
              publicCode: qrCode.publicCode,
              secret: oneTimeActivationSecret,
            });
          }
          loadData();
        }}
      />
    </WorkspaceShell>
  );
}
