import { Activity, CheckCircle2, Loader2, Play, RotateCcw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  BUSINESS_CATEGORIES,
  BUSINESS_CATEGORY_LABELS,
  REVIEW_LANGUAGES,
  REVIEW_LANGUAGE_LABELS,
  type BusinessCategorySlug,
  type ReviewLanguage,
} from '../../lib/validation/qr.ts';
import type { OutboxEventDto, PromptTemplateDto, ReviewGenerationJobDto } from '../../types/domain.ts';

interface AiOpsResponse {
  counts: {
    total: number;
    completed: number;
    processing: number;
    failed: number;
  };
  jobs: Array<ReviewGenerationJobDto & { businessId: number | null; qrCodeId: number; rating: number; language: string; attemptCount: number }>;
  outbox: OutboxEventDto[];
  webhookConfigured: boolean;
  geminiConfigured: boolean;
}

export function AdminAiOpsPage() {
  const [prompts, setPrompts] = useState<PromptTemplateDto[]>([]);
  const [ops, setOps] = useState<AiOpsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedCat, setSelectedCat] = useState<BusinessCategorySlug>('cafe');
  const [systemPromptDraft, setSystemPromptDraft] = useState('');
  const [savingPrompt, setSavingPrompt] = useState(false);

  // Prompt Test State
  const [testBizName, setTestBizName] = useState('Harbor Coffee Roasters');
  const [testRating, setTestRating] = useState(5);
  const [testTagsText, setTestTagsText] = useState('Great coffee, Cozy ambiance');
  const [testLanguage, setTestLanguage] = useState<ReviewLanguage>('en');
  const [runningTest, setRunningTest] = useState(false);
  const [testOutput, setTestOutput] = useState<{
    status: string;
    reviewDraft: string;
    followUpQuestion: string;
  } | null>(null);

  const loadAll = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      apiFetch<{ prompts: PromptTemplateDto[] }>('/api/admin/prompts', { requireAuth: true }),
      apiFetch<AiOpsResponse>('/api/admin/operations/jobs', { requireAuth: true }),
    ])
      .then(([pRes, opsRes]) => {
        setPrompts(pRes.prompts);
        setOps(opsRes);
        const active = pRes.prompts.find(
          (p) => p.categorySlug === selectedCat && p.isActive
        );
        if (active) setSystemPromptDraft(active.systemPrompt);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load AI operations.'))
      .finally(() => setLoading(false));
  }, [selectedCat]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSelectCategory = (slug: BusinessCategorySlug) => {
    setSelectedCat(slug);
    const active = prompts.find((p) => p.categorySlug === slug && p.isActive);
    if (active) setSystemPromptDraft(active.systemPrompt);
  };

  const handleCreatePromptVersion = async (e: FormEvent) => {
    e.preventDefault();
    setSavingPrompt(true);
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/prompts', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          categorySlug: selectedCat,
          systemPrompt: systemPromptDraft.trim(),
          activate: true,
        }),
      });
      setNotice(`Saved and activated new prompt version for ${BUSINESS_CATEGORY_LABELS[selectedCat]}.`);
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save prompt version.');
    } finally {
      setSavingPrompt(false);
    }
  };

  const handleActivateVersion = async (id: number) => {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/prompts/${id}/activate`, {
        method: 'POST',
        requireAuth: true,
      });
      setNotice('Prompt template version activated.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate prompt version.');
    }
  };

  const handleTestPrompt = async () => {
    setRunningTest(true);
    setError(null);
    setTestOutput(null);
    try {
      const res = await apiFetch<{
        output: { status: string; reviewDraft: string; followUpQuestion: string };
      }>('/api/admin/prompts/test', {
        method: 'POST',
        requireAuth: true,
        body: JSON.stringify({
          categorySlug: selectedCat,
          businessName: testBizName.trim(),
          rating: Number(testRating),
          tagLabels: testTagsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          language: testLanguage,
          systemPromptOverride: systemPromptDraft.trim() || undefined,
        }),
      });
      setTestOutput(res.output);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt test failed.');
    } finally {
      setRunningTest(false);
    }
  };

  const catVersions = prompts.filter((p) => p.categorySlug === selectedCat);

  return (
    <WorkspaceShell mode="admin" breadcrumb="Admin / AI Prompts & Job Monitor">
      {loading ? (
        <div className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-12 flex items-center justify-center gap-2 text-sm text-white/60">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading AI operations…</span>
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

          {/* Ops Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="text-xs text-white/55">Recent AI Jobs</div>
              <div className="text-2xl font-bold font-mono text-white mt-1 tabular-nums">
                {ops?.counts.total ?? 0}
              </div>
            </div>
            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="text-xs text-white/55">Completed</div>
              <div className="text-2xl font-bold font-mono text-[#68EF3F] mt-1 tabular-nums">
                {ops?.counts.completed ?? 0}
              </div>
            </div>
            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="text-xs text-white/55">Processing</div>
              <div className="text-2xl font-bold font-mono text-[#FFB37A] mt-1 tabular-nums">
                {ops?.counts.processing ?? 0}
              </div>
            </div>
            <div className="bg-[#0D0D10] border border-white/[0.12] rounded-2xl p-5">
              <div className="text-xs text-white/55">Failed / Retried</div>
              <div className="text-2xl font-bold font-mono text-[#FF77B4] mt-1 tabular-nums">
                {ops?.counts.failed ?? 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Versioned Prompt Editor */}
            <section className="lg:col-span-7 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.10]">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#68EF3F]" />
                  <h1 className="text-base font-semibold text-white">Category Prompt Templates</h1>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {BUSINESS_CATEGORIES.map((slug) => (
                    <button
                      key={slug}
                      type="button"
                      onClick={() => handleSelectCategory(slug)}
                      className={`px-2.5 py-1 text-xs rounded-lg border ${
                        selectedCat === slug
                          ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C] font-semibold'
                          : 'bg-[#141418] border-white/[0.14] text-white/75'
                      }`}
                    >
                      {BUSINESS_CATEGORY_LABELS[slug]}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleCreatePromptVersion} className="space-y-3">
                <textarea
                  rows={8}
                  value={systemPromptDraft}
                  onChange={(e) => setSystemPromptDraft(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed bg-[#141418] border border-white/[0.16] rounded-2xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingPrompt}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-xl"
                  >
                    {savingPrompt && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Publish New Active Version</span>
                  </button>
                  <button
                    type="button"
                    disabled={runningTest}
                    onClick={handleTestPrompt}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-white/[0.08] border border-white/[0.14] hover:bg-white/[0.12] rounded-xl"
                  >
                    {runningTest ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>Test Prompt Now</span>
                  </button>
                </div>
              </form>

              <div className="pt-3 border-t border-white/[0.10] space-y-2">
                <div className="text-xs font-medium text-white/70">Version History</div>
                {catVersions.map((ver) => (
                  <div
                    key={ver.id}
                    className="px-3.5 py-2.5 rounded-xl bg-[#141418] border border-white/[0.10] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-mono font-semibold text-white">
                        {ver.templateKey} · v{ver.version}
                      </span>
                      <span className="text-white/45 ml-2">
                        {new Date(ver.createdAt).toLocaleString()}
                      </span>
                    </div>
                    {ver.isActive ? (
                      <span className="inline-flex items-center gap-1 text-[#68EF3F] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Active
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleActivateVersion(ver.id)}
                        className="inline-flex items-center gap-1 text-white/70 hover:text-[#68EF3F]"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Rollback
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Controlled Prompt Tester */}
            <section className="lg:col-span-5 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-white/[0.10]">
                <Activity className="w-4 h-4 text-[#A9B2FF]" />
                <h2 className="text-sm font-semibold text-white">Test Fixture</h2>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-white/70 mb-1">Sample Business Name</label>
                  <input
                    type="text"
                    value={testBizName}
                    onChange={(e) => setTestBizName(e.target.value)}
                    className="w-full px-3 py-2 bg-[#141418] border border-white/[0.14] rounded-xl text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-white/70 mb-1">Star Rating</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={testRating}
                      onChange={(e) => setTestRating(Number(e.target.value))}
                      className="w-full px-3 py-2 font-mono bg-[#141418] border border-white/[0.14] rounded-xl text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-white/70 mb-1">Language</label>
                    <select
                      value={testLanguage}
                      onChange={(e) => setTestLanguage(e.target.value as ReviewLanguage)}
                      className="w-full px-3 py-2 bg-[#141418] border border-white/[0.14] rounded-xl text-white"
                    >
                      {REVIEW_LANGUAGES.map((l) => (
                        <option key={l} value={l} className="bg-[#141418] text-white">
                          {REVIEW_LANGUAGE_LABELS[l]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-white/70 mb-1">Comma-separated Tag Labels</label>
                  <input
                    type="text"
                    value={testTagsText}
                    onChange={(e) => setTestTagsText(e.target.value)}
                    className="w-full px-3 py-2 bg-[#141418] border border-white/[0.14] rounded-xl text-white"
                  />
                </div>

                {testOutput && (
                  <div className="p-4 rounded-2xl bg-[#141418] border border-[#68EF3F]/40 space-y-2">
                    <div className="font-mono text-[11px] text-[#68EF3F]">
                      status: {testOutput.status}
                    </div>
                    <p className="text-xs text-white leading-relaxed">
                      {testOutput.reviewDraft || testOutput.followUpQuestion}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Jobs & Outbox Table */}
          <section className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
            <div className="px-6 py-4 border-b border-white/[0.10] flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-white">Recent AI Review Jobs &amp; Outbox</h2>
              <div className="text-[11px] font-mono text-white/55">
                Gemini SDK: {ops?.geminiConfigured ? 'Configured' : 'Missing Key'} · n8n Webhook:{' '}
                {ops?.webhookConfigured ? 'Active' : 'Direct Server Mode'}
              </div>
            </div>
            {!ops?.jobs.length ? (
              <div className="p-6 text-xs text-white/50">No review drafting jobs recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/[0.10] bg-white/[0.04] text-xs font-medium text-white/55">
                      <th className="py-3 px-4">Job UUID</th>
                      <th className="py-3 px-4">Template</th>
                      <th className="py-3 px-4">Rating / Lang</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.08] text-xs">
                    {ops.jobs.map((job) => (
                      <tr key={job.jobUuid} className="hover:bg-white/[0.04]">
                        <td className="py-3 px-4 font-mono text-white/80">
                          {job.jobUuid.slice(0, 12)}…
                        </td>
                        <td className="py-3 px-4 font-mono text-white/70">
                          {job.promptTemplateKey} v{job.promptTemplateVersion}
                        </td>
                        <td className="py-3 px-4 font-mono text-white/70">
                          {job.rating}★ · {job.language}
                        </td>
                        <td className="py-3 px-4 font-mono text-white">{job.status}</td>
                        <td className="py-3 px-4 font-mono text-white/60">
                          {job.assistantStatus ?? job.errorCode ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </WorkspaceShell>
  );
}
