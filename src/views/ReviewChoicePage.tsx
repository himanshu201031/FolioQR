'use client';

import { AlertCircle, ArrowLeft, ExternalLink, Loader2, PenLine, Sparkles, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '../lib/api.ts';
import type { PublicSmartHubDto } from '../types/domain.ts';

export function ReviewChoicePage() {
  const { code = '' } = useParams<{ code: string }>();
  const [hub, setHub] = useState<PublicSmartHubDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<PublicSmartHubDto>(`/api/public/business/${encodeURIComponent(code)}`)
      .then((data) => {
        if (active) setHub(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load review page.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code]);

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="flex items-center gap-2.5 text-sm text-white/65">
          <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
          <span>Loading review options…</span>
        </div>
      </div>
    );
  }

  if (error || !hub || !hub.found || hub.status !== 'active' || !hub.business) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-8 text-center">
          <AlertCircle className="w-10 h-10 text-[#FF77B4] mx-auto" aria-hidden="true" />
          <h1 className="text-xl font-bold text-white mt-4">Review Link Unavailable</h1>
          <p className="text-sm text-white/60 mt-2">
            {error || 'This business review page is not currently active.'}
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center px-5 py-3 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl"
          >
            Back to FolioQR
          </Link>
        </div>
      </div>
    );
  }

  const { business, googleReviewUrl } = hub;

  return (
    <div className="min-h-screen bg-black text-white px-4 py-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-md bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 sm:p-8 space-y-6">
        {hub.hubMode && (
          <Link
            href={`/q/${encodeURIComponent(hub.publicCode)}`}
            prefetch={false}
            className="inline-flex items-center gap-1.5 text-xs text-white/55 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to {business.name}</span>
          </Link>
        )}

        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#141418] border border-white/[0.12] text-[11px] font-medium text-[#68EF3F]">
            <Star className="w-3.5 h-3.5 fill-[#68EF3F]" aria-hidden="true" />
            <span>Google Review · {business.categoryName}</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight mt-3">
            Share your experience at {business.name}
          </h1>
          <p className="text-sm text-white/60 mt-2 leading-relaxed">
            Every star rating is welcome. Choose how you would like to write your honest Google review.
          </p>
        </div>

        <div className="space-y-3">
          {googleReviewUrl ? (
            <a
              href={googleReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 w-full min-h-[64px] px-5 py-4 rounded-2xl bg-[#141418] hover:bg-white/[0.08] border border-white/[0.16] text-white transition-colors"
            >
              <span className="flex items-center gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/[0.08] text-white">
                  <PenLine className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-left">
                  <span className="block text-sm font-bold text-white">Write my own review</span>
                  <span className="block text-xs text-white/60 mt-0.5">
                    Open Google Reviews directly
                  </span>
                </span>
              </span>
              <ExternalLink className="w-4 h-4 text-white/50 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <div className="p-4 rounded-2xl bg-[#141418] border border-white/[0.12] text-xs text-white/60">
              No direct Google Review URL has been configured yet for this business.
            </div>
          )}

          {business.aiAssistantEnabled && (
            <Link
              href={`/review/${encodeURIComponent(hub.publicCode)}/assistant`}
              className="flex items-center justify-between gap-3 w-full min-h-[64px] px-5 py-4 rounded-2xl bg-[#68EF3F] hover:bg-[#56DC2E] text-[#0B0B0C] transition-colors"
            >
              <span className="flex items-center gap-3.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#0B0B0C]/15 text-[#0B0B0C]">
                  <Sparkles className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-left">
                  <span className="block text-sm font-bold">Help me write with AI</span>
                  <span className="block text-xs text-[#0B0B0C]/75 font-medium mt-0.5">
                    Pick your rating &amp; quick tags, edit freely before posting
                  </span>
                </span>
              </span>
              <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>

        <p className="text-[11px] text-white/45 text-center leading-relaxed">
          AI only organizes the rating, highlights, and notes you choose. You can edit or discard the draft anytime before posting on Google.
        </p>
      </div>
    </div>
  );
}
