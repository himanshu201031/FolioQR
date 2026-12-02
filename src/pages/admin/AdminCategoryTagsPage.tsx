import { FolderKanban, Loader2, Plus, Tag } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch } from '../../lib/api.ts';
import { TAG_SENTIMENTS, type TagSentiment } from '../../lib/validation/qr.ts';
import type { CategoryCatalogDto } from '../../types/domain.ts';

export function AdminCategoryTagsPage() {
  const [categories, setCategories] = useState<CategoryCatalogDto[]>([]);
  const [selectedCatId, setSelectedCatId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [newTagKey, setNewTagKey] = useState('');
  const [newTagLabel, setNewTagLabel] = useState('');
  const [newTagSentiment, setNewTagSentiment] = useState<TagSentiment>('positive');
  const [creatingTag, setCreatingTag] = useState(false);

  const loadCategories = useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch<{ categories: CategoryCatalogDto[] }>('/api/admin/categories', { requireAuth: true })
      .then((res) => {
        setCategories(res.categories);
        setSelectedCatId((prev) => prev ?? res.categories[0]?.id ?? null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load categories.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const handleCreateTag = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCatId) return;
    setCreatingTag(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/tags', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          categoryId: selectedCatId,
          tagKey: newTagKey.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          label: newTagLabel.trim(),
          sentiment: newTagSentiment,
          isCore: true,
          isActive: true,
        }),
      });
      setNewTagKey('');
      setNewTagLabel('');
      setNotice('Experience tag added.');
      loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add experience tag.');
    } finally {
      setCreatingTag(false);
    }
  };

  const handleToggleTagActive = async (tagId: number, nextActive: boolean) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/tags/${tagId}`, {
        method: 'PATCH',
        requireAuth: true,
        body: JSON.stringify({ isActive: nextActive }),
      });
      setNotice(nextActive ? 'Tag enabled for customers.' : 'Tag soft-disabled (preserved for audit history).');
      loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update tag.');
    }
  };

  const activeCategory = categories.find((c) => c.id === selectedCatId) ?? null;

  return (
    <WorkspaceShell mode="admin" breadcrumb="Admin / Categories & Experience Tags">
      {loading ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading category catalog…</span>
        </div>
      ) : (
        <div className="space-y-6">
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <aside className="lg:col-span-4 bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
              <div className="px-5 py-4 border-b border-white/[0.10] flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-[#68EF3F]" />
                <span className="text-sm font-semibold text-white">Business Categories</span>
              </div>
              <div className="divide-y divide-white/[0.08]">
                {categories.map((cat) => {
                  const selected = cat.id === selectedCatId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCatId(cat.id)}
                      className={`w-full text-left px-5 py-3.5 transition-colors ${
                        selected ? 'bg-[#0B1A09]' : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`text-sm font-semibold ${selected ? 'text-[#68EF3F]' : 'text-white'}`}>
                          {cat.name}
                        </span>
                        <span className="text-xs font-mono text-white/50">
                          {cat.tags.filter((t) => t.isActive).length} active
                        </span>
                      </div>
                      <p className="text-xs text-white/50 mt-1">{cat.description}</p>
                    </button>
                  );
                })}
              </div>
            </aside>

            <div className="lg:col-span-8 space-y-6">
              {activeCategory && (
                <>
                  <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6">
                    <div className="flex items-center gap-2 pb-4 border-b border-white/[0.10]">
                      <Plus className="w-4 h-4 text-[#68EF3F]" />
                      <h1 className="text-base font-semibold text-white">
                        Add Experience Tag to {activeCategory.name}
                      </h1>
                    </div>
                    <form onSubmit={handleCreateTag} className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-4">
                        <label className="block text-xs font-medium text-white/75 mb-1">Tag Key</label>
                        <input
                          type="text"
                          required
                          value={newTagKey}
                          onChange={(e) => setNewTagKey(e.target.value)}
                          placeholder="fresh_croissants"
                          className="w-full px-3 py-2 text-xs font-mono bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <label className="block text-xs font-medium text-white/75 mb-1">Display Label</label>
                        <input
                          type="text"
                          required
                          value={newTagLabel}
                          onChange={(e) => setNewTagLabel(e.target.value)}
                          placeholder="Fresh croissants"
                          className="w-full px-3 py-2 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-white/75 mb-1">Sentiment</label>
                        <select
                          value={newTagSentiment}
                          onChange={(e) => setNewTagSentiment(e.target.value as TagSentiment)}
                          className="w-full px-3 py-2 text-xs bg-[#141418] border border-white/[0.16] rounded-xl text-white"
                        >
                          {TAG_SENTIMENTS.map((s) => (
                            <option key={s} value={s} className="bg-[#141418] text-white">
                              {s}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-12">
                        <button
                          type="submit"
                          disabled={creatingTag}
                          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                        >
                          {creatingTag && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Create Category Tag</span>
                        </button>
                      </div>
                    </form>
                  </section>

                  <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
                    <div className="px-6 py-4 border-b border-white/[0.10] flex items-center gap-2">
                      <Tag className="w-4 h-4 text-[#FFB37A]" />
                      <h2 className="text-sm font-semibold text-white">
                        {activeCategory.name} Tags ({activeCategory.tags.length})
                      </h2>
                    </div>
                    <div className="divide-y divide-white/[0.08]">
                      {activeCategory.tags.map((tag) => (
                        <div key={tag.id} className="px-6 py-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-white">{tag.label}</span>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-mono rounded-md ${
                                  tag.sentiment === 'positive'
                                    ? 'bg-[#0F241B] text-[#58B58C]'
                                    : tag.sentiment === 'negative'
                                      ? 'bg-[#230E18] text-[#FF77B4]'
                                      : 'bg-white/[0.08] text-white/65'
                                }`}
                              >
                                {tag.sentiment}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-white/45 mt-0.5">
                              {tag.tagKey} · v{tag.version}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleTagActive(tag.id, !tag.isActive)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-xl border ${
                              tag.isActive
                                ? 'text-[#FF77B4] bg-[#230E18] border-[#FF77B4]/35'
                                : 'text-[#68EF3F] bg-[#0B1A09] border-[#68EF3F]/35'
                            }`}
                          >
                            {tag.isActive ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
}
