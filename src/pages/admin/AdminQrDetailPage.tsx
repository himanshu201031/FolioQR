import { ArrowLeft, ExternalLink, KeyRound, Loader2, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ActivationSecretBanner } from '../../components/ActivationSecretBanner.tsx';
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
import type { QrDetailResponse, UserProfileDto } from '../../types/domain.ts';

export function AdminQrDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [detail, setDetail] = useState<QrDetailResponse | null>(null);
  const [users, setUsers] = useState<UserProfileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Admin Override Form
  const [destinationUrl, setDestinationUrl] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [businessName, setBusinessName] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [reason, setReason] = useState('');
  const [savingDest, setSavingDest] = useState(false);

  // Owner Assignment & Credential State
  const [ownerUid, setOwnerUid] = useState('');
  const [savingOwner, setSavingOwner] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [reissuedSecret, setReissuedSecret] = useState<string | null>(null);

  const loadDetail = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      apiFetch<QrDetailResponse>(`/api/qr-codes/${encodeURIComponent(id)}`, { requireAuth: true }),
      apiFetch<{ users: UserProfileDto[] }>('/api/admin/users', { requireAuth: true }),
    ])
      .then(([res, usersRes]) => {
        setDetail(res);
        setUsers(usersRes.users);
        setDestinationUrl(res.qrCode.destinationUrl ?? '');
        if (res.qrCode.platform) setPlatform(res.qrCode.platform);
        setBusinessName(res.qrCode.businessName ?? '');
        setDestinationLabel(res.qrCode.destinationLabel ?? '');
        setOwnerUid(res.qrCode.ownerUid ?? '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load QR details.'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleUpdateDestination = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSavingDest(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/qr-codes/${detail.qrCode.id}/destination`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({
          destinationUrl: destinationUrl.trim(),
          platform: detail.qrCode.category === 'social_media' ? platform : null,
          businessName: businessName.trim() || null,
          destinationLabel: destinationLabel.trim() || null,
          reason: reason.trim(),
        }),
      });
      setReason('');
      setNotice('Destination updated and recorded in audit history.');
      loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update destination.');
    } finally {
      setSavingDest(false);
    }
  };

  const handleStatusChange = async (
    status: 'active' | 'disabled' | 'archived' | 'revoked' | 'expired'
  ) => {
    if (!detail) return;
    setSavingStatus(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/qr-codes/${detail.qrCode.id}/status`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ status, reason: `Admin set status to ${status}` }),
      });
      setNotice(`QR code status updated to ${status}.`);
      loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleAssignOwner = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSavingOwner(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/qr-codes/${detail.qrCode.id}/owner`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ ownerUid: ownerUid || null }),
      });
      setNotice('Customer assignment updated.');
      loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign owner.');
    } finally {
      setSavingOwner(false);
    }
  };

  const handleReissueCredential = async () => {
    if (!detail) return;
    setError(null);
    try {
      const res = await apiFetch<{ oneTimeActivationSecret: string }>(
        `/api/admin/qr-codes/${detail.qrCode.id}/reissue-activation`,
        { method: 'POST', requireAuth: true }
      );
      setReissuedSecret(res.oneTimeActivationSecret);
      loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reissue activation code.');
    }
  };

  const handleRevokeCredential = async () => {
    if (!detail) return;
    setError(null);
    try {
      await apiFetch(`/api/admin/qr-codes/${detail.qrCode.id}/revoke-activation`, {
        method: 'POST',
        requireAuth: true,
      });
      setReissuedSecret(null);
      setNotice('Unused activation credentials revoked.');
      loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke activation credentials.');
    }
  };

  const backHref =
    detail?.qrCode.category === 'google_review'
      ? '/admin/google-reviews'
      : detail?.qrCode.category === 'social_media'
        ? '/admin/social-media'
        : '/admin/custom-urls';

  return (
    <WorkspaceShell
      mode="admin"
      breadcrumb={`Admin / QR / ${detail?.qrCode.publicCode ?? id}`}
      action={
        <Link
          to={backHref}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Category</span>
        </Link>
      }
    >
      {loading ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading QR inspector…</span>
        </div>
      ) : !detail ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center text-sm text-[#FF77B4]">
          {error ?? 'QR code not found.'}
        </div>
      ) : (
        <div className="space-y-6">
          {reissuedSecret && (
            <ActivationSecretBanner
              publicCode={detail.qrCode.publicCode}
              activationSecret={reissuedSecret}
              onDismiss={() => setReissuedSecret(null)}
            />
          )}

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

          {/* Header Summary + Status Controls */}
          <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs text-white/55 font-mono">
                  {CATEGORY_LABELS[detail.qrCode.category]}
                  {detail.qrCode.platform ? ` · ${PLATFORM_LABELS[detail.qrCode.platform]}` : ''}
                </div>
                <div className="flex items-center gap-3 mt-1">
                  <h1 className="text-xl font-bold font-mono text-white tabular-nums">
                    {detail.qrCode.publicCode}
                  </h1>
                  <StatusText status={detail.qrCode.status} />
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs font-mono text-white/65">
                  <span>{detail.permanentUrl}</span>
                  <a
                    href={`/q/${encodeURIComponent(detail.qrCode.publicCode)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#68EF3F] hover:underline"
                  >
                    <span>Test Scan</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {detail.qrCode.status !== 'active' &&
                  (detail.qrCode.destinationUrl || detail.qrCode.hubMode || detail.qrCode.businessId) && (
                    <button
                      type="button"
                      disabled={savingStatus}
                      onClick={() => handleStatusChange('active')}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#236B4E] hover:bg-[#2c7f5e] rounded-xl whitespace-nowrap"
                    >
                      Reactivate
                    </button>
                  )}
                {detail.qrCode.status !== 'disabled' && (
                  <button
                    type="button"
                    disabled={savingStatus}
                    onClick={() => handleStatusChange('disabled')}
                    className="px-3.5 py-2 text-xs font-medium text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 hover:bg-[#331323] rounded-xl whitespace-nowrap"
                  >
                    Disable Code
                  </button>
                )}
                {detail.qrCode.status !== 'revoked' && (
                  <button
                    type="button"
                    disabled={savingStatus}
                    onClick={() => handleStatusChange('revoked')}
                    className="px-3.5 py-2 text-xs font-medium text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 hover:bg-[#331323] rounded-xl whitespace-nowrap"
                  >
                    Revoke
                  </button>
                )}
                {detail.qrCode.status !== 'expired' && (
                  <button
                    type="button"
                    disabled={savingStatus}
                    onClick={() => handleStatusChange('expired')}
                    className="px-3.5 py-2 text-xs font-medium text-[#FFB37A] bg-[#1E140E] border border-[#FFB37A]/35 hover:bg-[#2b1d14] rounded-xl whitespace-nowrap"
                  >
                    Mark Expired
                  </button>
                )}
                {detail.qrCode.status !== 'archived' && (
                  <button
                    type="button"
                    disabled={savingStatus}
                    onClick={() => handleStatusChange('archived')}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl whitespace-nowrap"
                  >
                    Archive
                  </button>
                )}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Admin Destination Override */}
            <section className="lg:col-span-7 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
              <div className="flex items-center gap-2 pb-4 border-b border-white/[0.10]">
                <ShieldAlert className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-white">
                  Admin Destination Override
                </h2>
              </div>

              <form onSubmit={handleUpdateDestination} className="mt-5 space-y-4">
                {detail.qrCode.category === 'social_media' && (
                  <div>
                    <label
                      htmlFor="admin-platform"
                      className="block text-xs font-medium text-white/75 mb-1.5"
                    >
                      Platform
                    </label>
                    <select
                      id="admin-platform"
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    >
                      {SOCIAL_PLATFORMS.map((p) => (
                        <option key={p} value={p} className="bg-[#141418] text-white">
                          {PLATFORM_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="admin-business"
                      className="block text-xs font-medium text-white/75 mb-1.5"
                    >
                      Business / Account Name
                    </label>
                    <input
                      id="admin-business"
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admin-label"
                      className="block text-xs font-medium text-white/75 mb-1.5"
                    >
                      Link Purpose / Label
                    </label>
                    <input
                      id="admin-label"
                      type="text"
                      value={destinationLabel}
                      onChange={(e) => setDestinationLabel(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-dest-url"
                    className="block text-xs font-medium text-white/75 mb-1.5"
                  >
                    Destination HTTPS URL
                  </label>
                  <input
                    id="admin-dest-url"
                    type="url"
                    required
                    value={destinationUrl}
                    onChange={(e) => setDestinationUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-reason"
                    className="block text-xs font-medium text-white/75 mb-1.5"
                  >
                    Audit Reason (required)
                  </label>
                  <input
                    id="admin-reason"
                    type="text"
                    required
                    minLength={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g., Customer requested new seasonal menu URL"
                    className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingDest}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                >
                  {savingDest && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Destination & Log Audit</span>
                </button>
              </form>
            </section>

            {/* Ownership & Activation Credentials */}
            <div className="lg:col-span-5 space-y-6">
              <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
                <h2 className="text-sm font-semibold text-white">Customer Assignment</h2>
                <form onSubmit={handleAssignOwner} className="mt-3 space-y-3">
                  <select
                    value={ownerUid}
                    onChange={(e) => setOwnerUid(e.target.value)}
                    aria-label="Assign customer owner"
                    className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  >
                    <option value="" className="bg-[#141418] text-white">Unassigned Inventory</option>
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid} className="bg-[#141418] text-white">
                        {u.displayName ? `${u.displayName} (${u.email})` : u.email}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={savingOwner}
                    className="px-4 py-2 text-xs font-medium text-white bg-white/[0.08] border border-white/[0.14] hover:bg-white/[0.14] rounded-xl"
                  >
                    {savingOwner ? 'Saving…' : 'Update Assignment'}
                  </button>
                </form>
              </section>

              <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#FFB37A]" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-white">Activation Credentials</h2>
                  </div>
                </div>

                {detail.activationCredentials.length === 0 ? (
                  <p className="text-xs text-white/50 mt-3">
                    No activation credentials issued for this code.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-white/[0.08] border border-white/[0.10] rounded-2xl bg-[#141418] overflow-hidden">
                    {detail.activationCredentials.map((cred) => {
                      const state = cred.usedAt
                        ? 'Used'
                        : cred.revokedAt
                          ? 'Revoked'
                          : 'Active';
                      return (
                        <div
                          key={cred.id}
                          className="px-3.5 py-2.5 flex items-center justify-between text-xs"
                        >
                          <span className="font-mono text-white">{cred.hint}</span>
                          <span className="text-white/60">
                            {state} · {cred.failedAttempts} failed
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {detail.qrCode.status === 'unconfigured' && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleReissueCredential}
                      className="px-3.5 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
                    >
                      Reissue Secret
                    </button>
                    <button
                      type="button"
                      onClick={handleRevokeCredential}
                      className="px-3.5 py-2 text-xs font-medium text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 hover:bg-[#331323] rounded-xl"
                    >
                      Revoke Unused
                    </button>
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Destination Change History */}
          <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.10]">
              <h2 className="text-sm font-semibold text-white">Destination Change History</h2>
            </div>
            {detail.changeLogs.length === 0 ? (
              <div className="p-6 text-xs text-white/50">
                No post-activation destination overrides have been made.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.10] bg-white/[0.04] text-xs font-medium text-white/55">
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">Old Destination</th>
                      <th className="py-3 px-4">New Destination</th>
                      <th className="py-3 px-4">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.08] text-xs">
                    {detail.changeLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.04]">
                        <td className="py-3 px-4 font-mono text-white/55 tabular-nums whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono text-white/55 max-w-xs truncate">
                          {log.oldDestinationUrl ?? '—'}
                        </td>
                        <td className="py-3 px-4 font-mono text-white max-w-xs truncate">
                          {log.newDestinationUrl}
                        </td>
                        <td className="py-3 px-4 text-white/75">{log.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <QrPrintStudio
            qrCode={detail.qrCode}
            onTemplateSaved={(updated) =>
              setDetail((prev) => (prev ? { ...prev, qrCode: updated } : prev))
            }
          />
        </div>
      )}
    </WorkspaceShell>
  );
}
