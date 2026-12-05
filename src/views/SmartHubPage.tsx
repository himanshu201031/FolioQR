'use client';

import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { SmartHubView } from '../components/SmartHubView.tsx';
import type { PublicSmartHubDto } from '../types/domain.ts';

export function SmartHubPage({ codeOverride }: { codeOverride?: string }) {
  const params = useParams<{ code: string }>();
  const code = (codeOverride ?? params.code ?? '').trim();
  const [hub, setHub] = useState<PublicSmartHubDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) return;
    let active = true;
    setLoading(true);
    fetch(`/api/public/business/${encodeURIComponent(code)}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => null)) as PublicSmartHubDto | null;
        if (!active) return;
        if (data && typeof data.found === 'boolean') {
          setHub(data);
        } else {
          setHub({
            found: false,
            publicCode: code.toUpperCase(),
            status: 'not_found',
            hubMode: false,
            business: null,
            links: [],
            googleReviewUrl: null,
            tags: [],
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setHub({
          found: false,
          publicCode: code.toUpperCase(),
          status: 'not_found',
          hubMode: false,
          business: null,
          links: [],
          googleReviewUrl: null,
          tags: [],
        });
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
          <span>Loading Smart Hub…</span>
        </div>
      </div>
    );
  }

  if (!hub) {
    return (
      <SmartHubView
        hub={{
          found: false,
          publicCode: code.toUpperCase(),
          status: 'not_found',
          hubMode: false,
          business: null,
          links: [],
          googleReviewUrl: null,
          tags: [],
        }}
      />
    );
  }

  return <SmartHubView hub={hub} />;
}
