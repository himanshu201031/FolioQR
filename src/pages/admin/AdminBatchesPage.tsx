import { Download, FileSpreadsheet, FileText, Grid2x2, KeyRound, Loader2, PackagePlus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch, downloadAuthorizedFile, postAuthorizedDownload } from '../../lib/api.ts';
import {
  CATEGORY_LABELS,
  PLATFORM_LABELS,
  QR_CATEGORIES,
  SOCIAL_PLATFORMS,
  type QrCategory,
  type SocialPlatform,
} from '../../lib/validation/qr.ts';
import type { QrBatchDto, QrCodeDto, QrTemplateDto, UserProfileDto } from '../../types/domain.ts';

interface BatchCreateResponse {
  batch: QrBatchDto;
  items: Array<{ qrCode: QrCodeDto; oneTimeActivationSecret: string }>;
}

export function AdminBatchesPage() {
  const [batches, setBatches] = useState<QrBatchDto[]>([]);
  const [templates, setTemplates] = useState<QrTemplateDto[]>([]);
  const [users, setUsers] = useState<UserProfileDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<QrCategory>('google_review');
  const [platform, setPlatform] = useState<SocialPlatform>('instagram');
  const [quantity, setQuantity] = useState(10);
  const [orderReference, setOrderReference] = useState('');
  const [ownerUid, setOwnerUid] = useState('');
  const [templateId, setTemplateId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<BatchCreateResponse | null>(null);

  const loadBatches = useCallback(() => {
    setLoading(true);
    Promise.all([
      apiFetch<{ batches: QrBatchDto[] }>('/api/admin/batches', { requireAuth: true }),
      apiFetch<{ templates: QrTemplateDto[] }>('/api/admin/templates', { requireAuth: true }),
      apiFetch<{ users: UserProfileDto[] }>('/api/admin/users', { requireAuth: true }),
    ])
      .then(([bRes, tRes, uRes]) => {
        setBatches(bRes.batches);
        setTemplates(tRes.templates);
        setUsers(uRes.users);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load batches.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const compatibleTemplates = templates.filter((t) =>
    t.compatibleCategories.includes(category)
  );

  const handleCreateBatch = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<BatchCreateResponse>('/api/admin/batches', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          name: name.trim(),
          category,
          platform: category === 'social_media' ? platform : null,
          quantity: Number(quantity),
          orderReference: orderReference.trim() || null,
          ownerUid: ownerUid || null,
          templateId: templateId ? Number(templateId) : null,
        }),
      });
      setCreatedResult(res);
      setName('');
      setOrderReference('');
      loadBatches();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate batch.');
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = async (key: string, url: string, filename: string) => {
    setDownloading(key);
    setError(null);
    try {
      await downloadAuthorizedFile(url, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setDownloading(null);
    }
  };

  return (
    <WorkspaceShell mode="admin" breadcrumb="Admin / Batches & Bulk Export">
      <div className="space-y-6">
        {error && (
          <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-3">
            {error}
          </div>
        )}

        {/* Newly Created Batch One-Time Activation Credentials */}
        {createdResult && (
          <section className="bg-[#1E140E] border border-[#FFB37A]/35 rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="w-5 h-5 text-[#FFB37A] mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Batch {createdResult.batch.batchCode} Generated ({createdResult.items.length} Codes)
                  </h2>
                  <p className="text-xs text-white/70 mt-1">
                    Save or print these one-time activation codes now for package inserts. CSV exports intentionally omit activation secrets.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={downloading !== null}
                  onClick={async () => {
                    setDownloading('inserts');
                    setError(null);
                    try {
                      await postAuthorizedDownload(
                        '/api/admin/batches/insert-sheet.pdf',
                        {
                          batchCode: createdResult.batch.batchCode,
                          items: createdResult.items.map((i) => ({
                            publicCode: i.qrCode.publicCode,
                            oneTimeActivationSecret: i.oneTimeActivationSecret,
                          })),
                        },
                        `batch-${createdResult.batch.batchCode}-activation-inserts.pdf`
                      );
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to export insert PDF.');
                    } finally {
                      setDownloading(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print Activation Inserts PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCreatedResult(null)}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-white/[0.08] border border-white/[0.14] hover:bg-white/[0.14] rounded-xl"
                >
                  Dismiss
                </button>
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto bg-[#0D0D10] border border-[#FFB37A]/25 rounded-2xl divide-y divide-white/[0.08]">
              {createdResult.items.map((item) => (
                <div
                  key={item.qrCode.id}
                  className="px-4 py-2 flex items-center justify-between text-xs font-mono"
                >
                  <span className="font-semibold text-white">/q/{item.qrCode.publicCode}</span>
                  <span className="text-[#68EF3F] select-all">{item.oneTimeActivationSecret}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Batch Generator Form */}
        <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
          <div className="flex items-center gap-2 pb-4 border-b border-white/[0.10]">
            <PackagePlus className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white">Generate New QR Batch</h2>
          </div>

          <form onSubmit={handleCreateBatch} className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="batch-name" className="block text-xs font-medium text-white/75 mb-1.5">
                Batch Name
              </label>
              <input
                id="batch-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., November Restaurant Stickers"
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              />
            </div>

            <div>
              <label htmlFor="batch-cat" className="block text-xs font-medium text-white/75 mb-1.5">
                Category
              </label>
              <select
                id="batch-cat"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as QrCategory);
                  setTemplateId('');
                }}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              >
                {QR_CATEGORIES.map((c) => (
                  <option key={c} value={c} className="bg-[#141418] text-white">
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="batch-qty" className="block text-xs font-medium text-white/75 mb-1.5">
                Quantity (1–100)
              </label>
              <input
                id="batch-qty"
                type="number"
                min={1}
                max={100}
                required
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              />
            </div>

            {category === 'social_media' && (
              <div>
                <label htmlFor="batch-plat" className="block text-xs font-medium text-white/75 mb-1.5">
                  Default Social Platform
                </label>
                <select
                  id="batch-plat"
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

            <div>
              <label htmlFor="batch-tpl" className="block text-xs font-medium text-white/75 mb-1.5">
                Print Template
              </label>
              <select
                id="batch-tpl"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              >
                <option value="" className="bg-[#141418] text-white">Default Compatible Template</option>
                {compatibleTemplates.map((t) => (
                  <option key={t.id} value={String(t.id)} className="bg-[#141418] text-white">
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="batch-order" className="block text-xs font-medium text-white/75 mb-1.5">
                Order Reference (optional)
              </label>
              <input
                id="batch-order"
                type="text"
                value={orderReference}
                onChange={(e) => setOrderReference(e.target.value)}
                placeholder="e.g., ORD-2026-412"
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              />
            </div>

            <div>
              <label htmlFor="batch-owner" className="block text-xs font-medium text-white/75 mb-1.5">
                Assign to Customer (optional)
              </label>
              <select
                id="batch-owner"
                value={ownerUid}
                onChange={(e) => setOwnerUid(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              >
                <option value="" className="bg-[#141418] text-white">Unassigned Inventory</option>
                {users.map((u) => (
                  <option key={u.uid} value={u.uid} className="bg-[#141418] text-white">
                    {u.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 flex justify-end pt-2">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
              >
                {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Generate Batch</span>
              </button>
            </div>
          </form>
        </section>

        {/* Batch Inventory Table */}
        <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.10]">
            <h2 className="text-sm font-semibold text-white">Generated Batches</h2>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-white/55">Loading batches…</div>
          ) : batches.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/55">
              No batches generated yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.10] bg-white/[0.04] text-xs font-medium text-white/55">
                    <th className="py-3 px-4">Batch Code</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Order Ref</th>
                    <th className="py-3 px-4 text-right">Count</th>
                    <th className="py-3 px-4 text-right">Exports</th>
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
                      <td className="py-3 px-4 font-mono text-white/55">
                        {b.orderReference ?? '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-white">
                        {b.quantityCreated}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={downloading !== null}
                            onClick={() =>
                              handleDownload(
                                `zip-${b.id}`,
                                `/api/admin/batches/${b.id}/export.zip`,
                                `batch-${b.batchCode}.zip`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
                          >
                            <Download className="w-3 h-3" />
                            <span>ZIP</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloading !== null}
                            onClick={() =>
                              handleDownload(
                                `a4-${b.id}`,
                                `/api/admin/batches/${b.id}/export-a4.pdf`,
                                `batch-${b.batchCode}-a4.pdf`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl"
                          >
                            <Grid2x2 className="w-3 h-3" />
                            <span>A4 PDF</span>
                          </button>
                          <button
                            type="button"
                            disabled={downloading !== null}
                            onClick={() =>
                              handleDownload(
                                `csv-${b.id}`,
                                `/api/admin/batches/${b.id}/inventory.csv`,
                                `batch-${b.batchCode}-inventory.csv`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl"
                          >
                            <FileSpreadsheet className="w-3 h-3" />
                            <span>CSV</span>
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
