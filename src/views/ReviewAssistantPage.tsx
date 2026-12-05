'use client';

import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '../lib/api.ts';
import { REVIEW_LANGUAGE_LABELS, type ReviewLanguage } from '../lib/validation/qr.ts';
import type { PublicSmartHubDto, ReviewGenerationJobDto } from '../types/domain.ts';

function getOrCreateSessionId(code: string): string {
  const key = `folioqr-review-session-${code.toUpperCase()}`;
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing && existing.length >= 8) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(key, created);
    return created;
  } catch {
    return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `rev-${crypto.randomUUID()}`;
  }
  return `rev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function ReviewAssistantPage() {
  const { code = '' } = useParams<{ code: string }>();
  const [hub, setHub] = useState<PublicSmartHubDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [rating, setRating] = useState<number>(5);
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [otherDetail, setOtherDetail] = useState('');
  const [comments, setComments] = useState('');
  const [language, setLanguage] = useState<ReviewLanguage>('en');

  const [generating, setGenerating] = useState(false);
  const [activeJob, setActiveJob] = useState<ReviewGenerationJobDto | null>(null);
  const [draftText, setDraftText] = useState('');
  const [followUpPrompt, setFollowUpPrompt] = useState<string | null>(null);
  const [clipboardCopied, setClipboardCopied] = useState(false);
  const [manualCopyFallback, setManualCopyFallback] = useState(false);

  const sessionId = useMemo(() => getOrCreateSessionId(code), [code]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<PublicSmartHubDto>(`/api/public/business/${encodeURIComponent(code)}`)
      .then((data) => {
        if (!active) return;
        setHub(data);
        if (data.business?.preferredLanguages?.length) {
          setLanguage(data.business.preferredLanguages[0]);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load review assistant.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  const toggleTag = (tagId: number) => {
    setSelectedTagIds((prev) => {
      if (prev.includes(tagId)) {
        return prev.filter((id) => id !== tagId);
      }
      if (prev.length >= 6) return prev;
      return [...prev, tagId];
    });
  };

  const pollJobUntilComplete = useCallback(async (jobUuid: string) => {
    for (let attempt = 0; attempt < 60; attempt++) {
      await new Promise((r) => setTimeout(r, 450));
      const res = await apiFetch<{ job: ReviewGenerationJobDto }>(
        `/api/reviews/jobs/${encodeURIComponent(jobUuid)}`
      );
      setActiveJob(res.job);
      if (res.job.status === 'completed') {
        if (res.job.assistantStatus === 'needs_more_detail') {
          setFollowUpPrompt(
            res.job.followUpQuestion || 'Could you share one quick highlight about your visit?'
          );
          setDraftText('');
        } else {
          setFollowUpPrompt(null);
          setDraftText(res.job.reviewDraft ?? '');
        }
        return;
      }
      if (res.job.status === 'failed' || res.job.status === 'cancelled' || res.job.status === 'expired') {
        throw new Error('Could not generate a review draft right now. Please try again.');
      }
    }
    throw new Error('Review drafting timed out. Please try again.');
  }, []);

  const triggerGeneration = useCallback(async () => {
    if (!hub?.found) return;
    setGenerating(true);
    setError(null);
    setClipboardCopied(false);
    setManualCopyFallback(false);

    try {
      const res = await apiFetch<{ job: ReviewGenerationJobDto }>('/api/reviews/generate', {
        method: 'POST',
        body: JSON.stringify({
          publicCode: hub.publicCode,
          sessionId,
          idempotencyKey: makeIdempotencyKey(),
          rating,
          tagIds: selectedTagIds,
          otherDetail: otherDetail.trim() || undefined,
          comments: comments.trim() || undefined,
          language,
        }),
      });
      setActiveJob(res.job);
      if (res.job.status === 'completed') {
        if (res.job.assistantStatus === 'needs_more_detail') {
          setFollowUpPrompt(
            res.job.followUpQuestion || 'Could you share one quick highlight about your visit?'
          );
          setDraftText('');
        } else {
          setFollowUpPrompt(null);
          setDraftText(res.job.reviewDraft ?? '');
        }
      } else {
        await pollJobUntilComplete(res.job.jobUuid);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to draft review.');
    } finally {
      setGenerating(false);
    }
  }, [hub, sessionId, rating, selectedTagIds, otherDetail, comments, language, pollJobUntilComplete]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await triggerGeneration();
  };

  const handleCopyAndContinue = async () => {
    if (!draftText.trim()) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(draftText.trim());
        setClipboardCopied(true);
        setManualCopyFallback(false);
      } else {
        setManualCopyFallback(true);
      }
    } catch {
      setManualCopyFallback(true);
    }
  };

  const handleDiscard = () => {
    setDraftText('');
    setActiveJob(null);
    setFollowUpPrompt(null);
    setClipboardCopied(false);
    setManualCopyFallback(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm text-white/65">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading AI review assistant…</span>
        </div>
      </div>
    );
  }

  if (!hub || !hub.found || hub.status !== 'active' || !hub.business) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <AlertCircle className="w-10 h-10 text-[#FF77B4] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white mt-4">Assistant Unavailable</h1>
          <p className="text-sm text-white/60 mt-2">
            {error || 'This QR code is not active for review assistance.'}
          </p>
        </div>
      </div>
    );
  }

  if (!hub.business.aiAssistantEnabled) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <AlertCircle className="w-10 h-10 text-[#FFB37A] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white mt-4">AI Assistant Paused</h1>
          <p className="text-sm text-white/60 mt-2">
            This business currently accepts direct reviews on Google.
          </p>
          {hub.googleReviewUrl && (
            <a
              href={hub.googleReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-2 px-5 py-3 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] rounded-xl"
            >
              <span>Open Google Reviews</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    );
  }

  const availableLanguages =
    hub.business.preferredLanguages?.length > 0
      ? hub.business.preferredLanguages
      : (['en', 'hi', 'hinglish'] as ReviewLanguage[]);

  return (
    <div className="min-h-screen bg-black text-white px-4 py-8 flex flex-col items-center">
      <div className="w-full max-w-lg bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <Link
            href={`/review/${encodeURIComponent(hub.publicCode)}`}
            className="inline-flex items-center gap-1.5 text-xs text-white/60 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </Link>
          <span className="px-2.5 py-1 rounded-md bg-[#141418] border border-white/[0.12] text-[11px] font-medium text-[#68EF3F]">
            {hub.business.categoryName}
          </span>
        </div>

        <div>
          <h1 className="text-xl font-bold text-white">{hub.business.name}</h1>
          <p className="text-xs text-white/60 mt-1">
            Select your star rating, tap up to 6 highlights, and optionally add a note to draft your review.
          </p>
        </div>

        {error && (
          <div className="text-xs text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-3">
            {error}
          </div>
        )}

        {followUpPrompt && (
          <div className="text-xs text-[#FFB37A] bg-[#1E140E] border border-[#FFB37A]/35 rounded-2xl px-4 py-3">
            <span className="font-semibold block mb-1">One quick detail needed</span>
            {followUpPrompt}
          </div>
        )}

        {draftText ? (
          /* Editable Draft View */
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="review-draft-editor" className="text-xs font-semibold text-white">
                  Your Editable Review Draft ({rating} ★)
                </label>
                <span className="text-[11px] font-mono text-white/45">
                  {draftText.length} chars
                </span>
              </div>
              <textarea
                id="review-draft-editor"
                rows={5}
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  setClipboardCopied(false);
                }}
                className="w-full px-4 py-3 text-sm leading-relaxed bg-[#141418] border border-[#68EF3F]/60 rounded-2xl text-white focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              />
            </div>

            {clipboardCopied && (
              <div className="text-xs text-[#68EF3F] bg-[#0B1A09] border border-[#68EF3F]/35 rounded-2xl px-4 py-3 space-y-2">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Check className="w-4 h-4" />
                  <span>Review copied to your clipboard</span>
                </div>
                {hub.googleReviewUrl && (
                  <a
                    href={hub.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
                  >
                    <span>Open Google Review Page to Paste</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            {manualCopyFallback && (
              <div className="text-xs text-[#FFB37A] bg-[#1E140E] border border-[#FFB37A]/35 rounded-2xl px-4 py-3 space-y-2">
                <p>
                  Clipboard access was blocked by this browser view. Long-press or select the text box above to copy your review, then open Google Reviews below.
                </p>
                {hub.googleReviewUrl && (
                  <a
                    href={hub.googleReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
                  >
                    <span>Continue to Google Reviews</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyAndContinue}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-2xl transition-colors"
              >
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copy review &amp; continue to Google</span>
              </button>

              {hub.googleReviewUrl && !clipboardCopied && (
                <a
                  href={hub.googleReviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#141418] border border-white/[0.14] hover:bg-white/[0.08] rounded-xl"
                >
                  <span>Open Google Reviews directly</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={generating}
                  onClick={triggerGeneration}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-white/[0.07] hover:bg-white/[0.12] border border-white/[0.14] disabled:opacity-50 rounded-xl"
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#68EF3F]" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>Regenerate</span>
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 hover:bg-[#331323] rounded-xl"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Discard</span>
                </button>
              </div>
            </div>

            {activeJob && (
              <div className="text-[11px] font-mono text-white/35 text-center">
                Draft ID: {activeJob.jobUuid.slice(0, 8)} · {activeJob.promptTemplateKey}
              </div>
            )}
          </div>
        ) : (
          /* Input Builder Form */
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Star Rating */}
            <div>
              <span className="block text-xs font-medium text-white/75 mb-2">
                Your Star Rating
              </span>
              <div
                role="radiogroup"
                aria-label="Star rating"
                className="flex items-center justify-between gap-2"
              >
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= rating;
                  return (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      aria-label={`${star} star${star === 1 ? '' : 's'}`}
                      onClick={() => setRating(star)}
                      className={`flex-1 min-h-[48px] flex items-center justify-center rounded-xl border transition-colors ${
                        active
                          ? 'bg-[#0B1A09] border-[#68EF3F] text-[#68EF3F]'
                          : 'bg-[#141418] border-white/[0.14] text-white/35 hover:text-white/70'
                      }`}
                    >
                      <Star
                        className={`w-5 h-5 ${active ? 'fill-[#68EF3F]' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category-Specific Experience Tags */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-white/75">
                  What stood out? (Select up to 6)
                </span>
                <span className="text-[11px] font-mono text-white/45">
                  {selectedTagIds.length}/6
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {hub.tags.map((tag) => {
                  const selected = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => toggleTag(tag.id)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C] font-semibold'
                          : 'bg-[#141418] border-white/[0.14] text-white/80 hover:bg-white/[0.08]'
                      }`}
                    >
                      {tag.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Other Highlight */}
            <div>
              <label htmlFor="rev-other" className="block text-xs font-medium text-white/75 mb-1.5">
                Other highlight (optional)
              </label>
              <input
                id="rev-other"
                type="text"
                maxLength={120}
                value={otherDetail}
                onChange={(e) => setOtherDetail(e.target.value)}
                placeholder="e.g., Great window seating or specific item"
                className="w-full px-3.5 py-2.5 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              />
            </div>

            {/* Optional Visit Comments */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="rev-comments" className="text-xs font-medium text-white/75">
                  Additional notes (optional)
                </label>
                <span className="text-[11px] font-mono text-white/45">
                  {comments.length}/500
                </span>
              </div>
              <textarea
                id="rev-comments"
                rows={3}
                maxLength={500}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Share anything else from your visit in your own words…"
                className="w-full px-3.5 py-2.5 text-sm bg-[#141418] border border-white/[0.16] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F]"
              />
            </div>

            {/* Output Language Selector */}
            <div>
              <span className="block text-xs font-medium text-white/75 mb-2">
                Review Language
              </span>
              <div className="grid grid-cols-3 gap-2">
                {availableLanguages.map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
                      language === lang
                        ? 'bg-[#68EF3F] border-[#68EF3F] text-[#0B0B0C] font-semibold'
                        : 'bg-[#141418] border-white/[0.14] text-white/75 hover:bg-white/[0.08]'
                    }`}
                  >
                    {REVIEW_LANGUAGE_LABELS[lang]}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] disabled:opacity-50 rounded-2xl transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Drafting your review…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Draft Review with AI</span>
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
