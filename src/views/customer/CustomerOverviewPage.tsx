'use client';

import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  Printer,
  QrCode,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ActivationSecretBanner } from '../../components/ActivationSecretBanner.tsx';
import {
  CategoryDistributionChart,
  DailyScanTrendChart,
} from '../../components/DashboardCharts.tsx';
import { QrCreateModal } from '../../components/QrCreateModal.tsx';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { useDashboardEntrance } from '../../lib/animations.ts';
import { apiFetch } from '../../lib/api.ts';
import type { AnalyticsSummaryDto } from '../../types/domain.ts';

interface CustomerOverviewResponse {
  totalCodes: number;
  activeCount: number;
  unconfiguredCount: number;
  disabledCount: number;
  totalScans: number;
}

export function CustomerOverviewPage() {
  const router = useRouter();
  const [data, setData] = useState<CustomerOverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummaryDto | null>(null);
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [loading, setLoading] = useState(true);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState<{
    publicCode: string;
    secret: string;
  } | null>(null);
  const [recentCreatedQr, setRecentCreatedQr] = useState<{ id: number; publicCode: string } | null>(
    null
  );
  const [claimCode, setClaimCode] = useState('');
  const dashboardRef = useRef<HTMLDivElement>(null);

  useDashboardEntrance(dashboardRef, [loading, Boolean(data)]);

  const loadOverview = useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch<CustomerOverviewResponse>('/api/overview')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load overview.'))
      .finally(() => setLoading(false));
  }, []);

  const loadAnalytics = useCallback(() => {
    setLoadingAnalytics(true);
    apiFetch<AnalyticsSummaryDto>(`/api/analytics?days=${days}`)
      .then(setAnalytics)
      .catch((err) =>
        setError((prev) => prev ?? (err instanceof Error ? err.message : 'Unable to load scan charts.')),
      )
      .finally(() => setLoadingAnalytics(false));
  }, [days]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleClaimSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = claimCode.trim().toUpperCase();
    if (!clean) return;
    router.push(`/activate/${encodeURIComponent(clean)}`);
  };

  const totalCodes = data?.totalCodes ?? 0;
  const activePct = totalCodes > 0 ? Math.round(((data?.activeCount ?? 0) / totalCodes) * 100) : 0;
  const unconfiguredPct =
    totalCodes > 0 ? Math.round(((data?.unconfiguredCount ?? 0) / totalCodes) * 100) : 0;
  const disabledPct =
    totalCodes > 0 ? Math.max(0, 100 - activePct - unconfiguredPct) : 0;

  return (
    <WorkspaceShell
      mode="customer"
      breadcrumb="Dashboard / Overview"
      action={
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Create QR Code</span>
        </button>
      }
    >
      <div ref={dashboardRef} className="space-y-6">
        {revealedSecret && (
          <ActivationSecretBanner
            publicCode={revealedSecret.publicCode}
            activationSecret={revealedSecret.secret}
            onDismiss={() => setRevealedSecret(null)}
          />
        )}

        {recentCreatedQr && (
          <div className="bg-[#0F241B] border border-[#58B58C]/35 rounded-3xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-white/80">
              Dynamic QR code{' '}
              <span className="font-mono font-semibold text-[#68EF3F]">
                {recentCreatedQr.publicCode}
              </span>{' '}
              is ready for printing on the White and Black cards.
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/dashboard/qr-codes/${recentCreatedQr.id}#print-cards`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap transition-colors"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Go to Print Cards</span>
              </Link>
              <button
                type="button"
                onClick={() => setRecentCreatedQr(null)}
                className="px-2.5 py-1.5 text-xs text-white/60 hover:text-white transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-3">
            {error}
          </div>
        )}

        {/* Bento KPI Strip (Featured Neon Green + Dark Glass + Cobalt) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div
            data-animate="kpi"
            className="rounded-3xl bg-[#68EF3F] text-[#0B0B0C] p-5 flex flex-col justify-between min-h-[126px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-black/65">
                My QR Codes
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#0B0B0C] px-2.5 py-0.5 text-[11px] font-mono font-semibold text-white">
                <QrCode className="size-3 text-[#68EF3F]" aria-hidden="true" />
                <span>Fleet</span>
              </span>
            </div>
            <div className="text-4xl font-light tracking-tight mt-3 tabular-nums">
              {loading ? '—' : data?.totalCodes ?? 0}
            </div>
          </div>

          <div
            data-animate="kpi"
            className="rounded-3xl border border-white/[0.12] bg-white/[0.06] p-5 flex flex-col justify-between min-h-[126px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                Active
              </div>
              <span className="grid size-8 place-items-center rounded-xl bg-[#236B4E] text-[#58B58C]">
                <CheckCircle2 className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-3">
              <div className="text-4xl font-light tracking-tight text-white tabular-nums">
                {loading ? '—' : data?.activeCount ?? 0}
              </div>
              <span className="font-mono text-xs text-[#58B58C] tabular-nums">{activePct}% live</span>
            </div>
          </div>

          <div
            data-animate="kpi"
            className="rounded-3xl border border-white/[0.12] bg-white/[0.06] p-5 flex flex-col justify-between min-h-[126px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/55">
                Unconfigured
              </div>
              <span className="grid size-8 place-items-center rounded-xl bg-[#B35D33] text-[#FFB37A]">
                <Clock className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-2 mt-3">
              <div className="text-4xl font-light tracking-tight text-white tabular-nums">
                {loading ? '—' : data?.unconfiguredCount ?? 0}
              </div>
              <span className="font-mono text-xs text-[#FFB37A] tabular-nums">Ready to claim</span>
            </div>
          </div>

          <div
            data-animate="kpi"
            className="rounded-3xl bg-[#2E43FF] text-white p-5 flex flex-col justify-between min-h-[126px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-white/75">
                Total Scans
              </div>
              <span className="grid size-8 place-items-center rounded-xl bg-black/30 text-[#68EF3F]">
                <Activity className="size-4" aria-hidden="true" />
              </span>
            </div>
            <div className="text-4xl font-light tracking-tight mt-3 tabular-nums">
              {loading ? '—' : data?.totalScans ?? 0}
            </div>
          </div>
        </div>

        {/* Portfolio Readiness Tick Meter + Bento Quick Actions */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div
            data-animate="panel"
            className="lg:col-span-5 bg-white/[0.06] border border-white/[0.12] rounded-3xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-white/60">
                  Portfolio Readiness
                </h2>
                <span className="font-mono text-xs text-[#68EF3F] tabular-nums">
                  {activePct}% active
                </span>
              </div>

              {/* Tick-bar indicator inspired by finance-bento */}
              <div className="mt-4 flex items-end justify-between gap-1 h-5" aria-hidden="true">
                {Array.from({ length: 32 }, (_, idx) => {
                  const pct = ((idx + 1) / 32) * 100;
                  const isActiveTick = pct <= activePct;
                  const isUnconfTick = !isActiveTick && pct <= activePct + unconfiguredPct;
                  const tall = idx % 6 === 0;
                  return (
                    <span
                      key={idx}
                      className={`w-[2px] rounded-full transition-colors ${
                        tall ? 'h-5' : 'h-3'
                      } ${
                        isActiveTick
                          ? 'bg-[#68EF3F]'
                          : isUnconfTick
                            ? 'bg-[#FFB37A]'
                            : 'bg-white/20'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3 text-xs tabular-nums">
              <span className="font-medium text-[#58B58C]">{data?.activeCount ?? 0} Active</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="font-medium text-[#FFB37A]">{data?.unconfiguredCount ?? 0} Unconfigured</span>
              <span aria-hidden="true" className="text-white/25">·</span>
              <span className="font-medium text-[#FF77B4]">{data?.disabledCount ?? 0} Disabled</span>
            </div>
          </div>

          <div data-animate="panel" className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              href="/dashboard/generator"
              className="group rounded-3xl bg-[#2E43FF] hover:bg-[#2538db] p-5 text-white transition-all hover:-translate-y-0.5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <Layers className="size-5 text-[#A9B2FF]" aria-hidden="true" />
                <ArrowRight className="size-4 opacity-80 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="mt-4">
                <div className="text-sm font-semibold">Batch Generator</div>
                <div className="text-[11px] text-white/75 mt-0.5">Generate N codes &amp; A4 PDF</div>
              </div>
            </Link>

            <Link
              href="/dashboard/analytics"
              className="group rounded-3xl bg-[#236B4E] hover:bg-[#1d5b42] p-5 text-white transition-all hover:-translate-y-0.5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <BarChart3 className="size-5 text-[#68EF3F]" aria-hidden="true" />
                <ArrowRight className="size-4 opacity-80 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="mt-4">
                <div className="text-sm font-semibold">Scan Analytics</div>
                <div className="text-[11px] text-white/75 mt-0.5">Daily volume &amp; devices</div>
              </div>
            </Link>

            <Link
              href="/dashboard/qr-codes"
              className="group rounded-3xl bg-[#B35D33] hover:bg-[#9c502b] p-5 text-white transition-all hover:-translate-y-0.5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between">
                <QrCode className="size-5 text-[#FFB37A]" aria-hidden="true" />
                <ArrowRight className="size-4 opacity-80 group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="mt-4">
                <div className="text-sm font-semibold">QR Inventory</div>
                <div className="text-[11px] text-white/75 mt-0.5">Print artwork &amp; requests</div>
              </div>
            </Link>
          </div>
        </div>

        {/* Claim Physical QR Panel */}
        <div
          data-animate="panel"
          className="rounded-3xl border border-white/[0.12] bg-[#0D0D10] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-white">Activate a Printed QR Package</h2>
            <p className="text-xs text-white/55 mt-1">
              Enter the public code printed below your QR square to claim and configure its destination.
            </p>
          </div>
          <form onSubmit={handleClaimSubmit} className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
              placeholder="e.g. A8F2K9M4"
              aria-label="QR Public Code"
              className="w-40 px-3 py-2 text-xs font-mono uppercase bg-[#141418] text-white placeholder:text-white/35 border border-white/[0.16] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl whitespace-nowrap transition-colors"
            >
              Open Setup
            </button>
          </form>
        </div>

        {/* Responsive Recharts Analytics Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <DailyScanTrendChart
              data={analytics?.dailySeries ?? []}
              loading={loadingAnalytics}
              days={days}
              onDaysChange={setDays}
              headerAction={
                <Link
                  href="/dashboard/analytics"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#68EF3F] hover:underline whitespace-nowrap"
                >
                  <span>Full analytics</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              }
            />
          </div>

          <div className="lg:col-span-5">
            <CategoryDistributionChart
              data={analytics?.byCategory ?? []}
              loading={loadingAnalytics}
              headerAction={
                <Link
                  href="/dashboard/qr-codes"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#68EF3F] hover:underline whitespace-nowrap"
                >
                  <span>Manage codes</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              }
            />
          </div>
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
          loadOverview();
          loadAnalytics();
        }}
      />
    </WorkspaceShell>
  );
}
