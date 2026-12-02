import { Loader2, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { useDashboardEntrance } from '../../lib/animations.ts';
import { apiFetch } from '../../lib/api.ts';
import { CATEGORY_LABELS, QR_CATEGORIES, type QrCategory } from '../../lib/validation/qr.ts';
import type { QrTemplateDto } from '../../types/domain.ts';

export function AdminTemplatesPage() {
  const [templates, setTemplates] = useState<QrTemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [categories, setCategories] = useState<QrCategory[]>(['google_review']);
  const [widthMm, setWidthMm] = useState(85);
  const [heightMm, setHeightMm] = useState(110);
  const [qrXMm, setQrXMm] = useState(18);
  const [qrYMm, setQrYMm] = useState(28);
  const [qrSizeMm, setQrSizeMm] = useState(49);
  const [titleText, setTitleText] = useState('Scan QR Code');
  const [subtitleText, setSubtitleText] = useState('Point your phone camera to open');
  const [ctaText, setCtaText] = useState('Scan here');
  const [hasBleedMarks, setHasBleedMarks] = useState(true);
  const [saving, setSaving] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);

  useDashboardEntrance(pageRef, [loading, templates.length]);

  const loadTemplates = useCallback(() => {
    setLoading(true);
    apiFetch<{ templates: QrTemplateDto[] }>('/api/admin/templates', { requireAuth: true })
      .then((res) => setTemplates(res.templates))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load templates.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  const handleTogglePublished = async (tpl: QrTemplateDto) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/templates/${tpl.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ isPublished: !tpl.isPublished }),
      });
      loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update template.');
    }
  };

  const toggleCat = (cat: QrCategory) => {
    setCategories((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((c) => c !== cat) : prev) : [...prev, cat]
    );
  };

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/admin/templates', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          description: description.trim(),
          compatibleCategories: categories,
          widthMm: Number(widthMm),
          heightMm: Number(heightMm),
          qrXMm: Number(qrXMm),
          qrYMm: Number(qrYMm),
          qrSizeMm: Number(qrSizeMm),
          titleText: titleText.trim(),
          subtitleText: subtitleText.trim(),
          ctaText: ctaText.trim(),
          isPublished: true,
          hasBleedMarks,
          themeConfig: {
            backgroundHex: '#FFFFFF',
            accentHex: '#1D4ED8',
            textHex: '#0F172A',
            mutedTextHex: '#475569',
            borderHex: '#CBD5E1',
            layoutVariant: 'counter',
          },
        }),
      });
      setShowCreate(false);
      setName('');
      setSlug('');
      setDescription('');
      loadTemplates();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create print template.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceShell
      mode="admin"
      breadcrumb="Admin / Print Templates"
      action={
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{showCreate ? 'Close Builder' : 'New Template'}</span>
        </button>
      }
    >
      <div ref={pageRef} className="space-y-6">
        {error && (
          <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-3">
            {error}
          </div>
        )}

        {showCreate && (
          <section data-animate="panel" className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
            <h2 className="text-base font-semibold text-white">Create Data-Driven Print Template</h2>
            <form onSubmit={handleCreateTemplate} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">Template Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Retail Counter Stand (85 × 110 mm)"
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">Slug</label>
                <input
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="retail-counter-stand"
                  className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">Description</label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="High-contrast counter display card"
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>

              <div className="md:col-span-3">
                <span className="block text-xs font-medium text-white/75 mb-1.5">
                  Compatible Categories
                </span>
                <div className="flex flex-wrap gap-2">
                  {QR_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCat(cat)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-xl border ${
                        categories.includes(cat)
                          ? 'border-[#68EF3F] bg-[#68EF3F] text-[#0B0B0C] font-semibold'
                          : 'border-white/[0.14] bg-[#141418] text-white/70 hover:text-white'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 md:col-span-3">
                <div>
                  <label className="block text-xs font-medium text-white/75 mb-1.5">Width (mm)</label>
                  <input
                    type="number"
                    min={30}
                    max={420}
                    value={widthMm}
                    onChange={(e) => setWidthMm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/75 mb-1.5">Height (mm)</label>
                  <input
                    type="number"
                    min={30}
                    max={420}
                    value={heightMm}
                    onChange={(e) => setHeightMm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-white/75 mb-1.5">QR Size (mm)</label>
                  <input
                    type="number"
                    min={20}
                    max={200}
                    value={qrSizeMm}
                    onChange={(e) => setQrSizeMm(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">QR X (mm)</label>
                <input
                  type="number"
                  min={4}
                  value={qrXMm}
                  onChange={(e) => setQrXMm(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">QR Y (mm)</label>
                <input
                  type="number"
                  min={4}
                  value={qrYMm}
                  onChange={(e) => setQrYMm(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs text-white/80">
                  <input
                    type="checkbox"
                    checked={hasBleedMarks}
                    onChange={(e) => setHasBleedMarks(e.target.checked)}
                    className="rounded border-white/25 bg-[#141418] accent-[#68EF3F]"
                  />
                  <span>Include 3mm bleed & crop marks</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">Headline Copy</label>
                <input
                  type="text"
                  required
                  value={titleText}
                  onChange={(e) => setTitleText(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">Subtitle Copy</label>
                <input
                  type="text"
                  value={subtitleText}
                  onChange={(e) => setSubtitleText(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-white/75 mb-1.5">CTA Copy</label>
                <input
                  type="text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
              </div>

              <div className="md:col-span-3 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Publish Template</span>
                </button>
              </div>
            </form>
          </section>
        )}

        <div data-animate="panel" className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
          <div className="px-6 py-4 border-b border-white/[0.10]">
            <h1 className="text-base font-semibold text-white">Print Templates</h1>
          </div>

          {loading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-sm text-white/60">
              <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
              <span>Loading templates…</span>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.10] bg-white/[0.04] text-xs font-medium text-white/55">
                    <th className="py-3 px-4">Template</th>
                    <th className="py-3 px-4">Categories</th>
                    <th className="py-3 px-4">Dimensions</th>
                    <th className="py-3 px-4">QR Box (mm)</th>
                    <th className="py-3 px-4">Version</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08] text-xs">
                  {templates.map((tpl) => (
                    <tr key={tpl.id} data-animate="row" className="hover:bg-white/[0.04]">
                      <td className="py-3 px-4">
                        <div className="font-medium text-white">{tpl.name}</div>
                        <div className="text-white/55">{tpl.description}</div>
                      </td>
                      <td className="py-3 px-4 text-white/75">
                        {tpl.compatibleCategories
                          .map((c) => CATEGORY_LABELS[c])
                          .join(' · ')}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-white/80">
                        {tpl.widthMm} × {tpl.heightMm} mm
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-white/60">
                        ({tpl.qrXMm}, {tpl.qrYMm}) {tpl.qrSizeMm}mm
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-white/60">
                        v{tpl.version}
                      </td>
                      <td className="py-3 px-4 font-medium">
                        <span className={tpl.isPublished ? 'text-[#58B58C]' : 'text-white/45'}>
                          {tpl.isPublished ? 'Published' : 'Unpublished'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleTogglePublished(tpl)}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-white/[0.07] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl"
                        >
                          {tpl.isPublished ? 'Unpublish' : 'Publish'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
