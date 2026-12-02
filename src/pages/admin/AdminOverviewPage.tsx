import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  FolderKanban,
  Inbox,
  Layers,
  QrCode,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CategoryDistributionChart,
  DailyScanTrendChart,
} from '../../components/DashboardCharts.tsx';
import { WorkspaceShell } from '../../components/WorkspaceShell.tsx';
import { useDashboardEntrance } from '../../lib/animations.ts';
import { apiFetch } from '../../lib/api.ts';
import type { AnalyticsSummaryDto, DestinationChangeLogDto } from '../../types/domain.ts';

interface AdminOverviewResponse {
  totalCodes: number;
  activeCount: number;
  unconfiguredCount: number;
  disabledCount: number;
  totalScans: number;
  totalUsers: number;
  recentChanges: DestinationChangeLogDto[];
}

export function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummaryDto | null>(null);
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [loading, setLoading] = useState(true);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useDashboardEntrance(containerRef, [loading, Boolean(data)]);

  useEffect(() => {
    setLoading(true);
    apiFetch<AdminOverviewResponse>('/api/admin/overview', { requireAuth: true })
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load admin overview.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setLoadingAnalytics(true);
    apiFetch<AnalyticsSummaryDto>(`/api/admin/analytics?days=${days}`, { requireAuth: true })
      .then(setAnalytics)
      .catch((err) =>
        setError((prev) => prev ?? (err instanceof Error ? err.message : 'Unable to load scan charts.')),
      )
      .finally(() => setLoadingAnalytics(false));
  }, [days]);

  const kpiCards = [
    {
      label: 'Total QR Codes',
      value: data?.totalCodes ?? 0,
      accent: 'bg-[#68EF3F]',
      textColor: 'text-[#0B0B0C]',
      labelColor: 'text-black/65',
      iconBg: 'bg-[#0B0B0C] text-[#68EF3F]',
      Icon: QrCode,
    },
    {
      label: 'Active',
      value: data?.activeCount ?? 0,
      accent: 'border border-white/[0.12] bg-white/[0.06]',
      textColor: 'text-[#58B58C]',
      labelColor: 'text-white/55',
      iconBg: 'bg-[#236B4E] text-[#58B58C]',
      Icon: CheckCircle2,
    },
    {
      label: 'Unconfigured',
      value: data?.unconfiguredCount ?? 0,
      accent: 'border border-white/[0.12] bg-white/[0.06]',
      textColor: 'text-[#FFB37A]',
      labelColor: 'text-white/55',
      iconBg: 'bg-[#B35D33] text-[#FFB37A]',
      Icon: Clock,
    },
    {
      label: 'Disabled',
      value: data?.disabledCount ?? 0,
      accent: 'border border-white/[0.12] bg-white/[0.06]',
      textColor: 'text-[#FF77B4]',
      labelColor: 'text-white/55',
      iconBg: 'bg-[#C81E68] text-[#FF77B4]',
      Icon: ShieldAlert,
    },
    {
      label: 'Total Scans',
      value: data?.totalScans ?? 0,
      accent: 'border border-white/[0.12] bg-white/[0.06]',
      textColor: 'text-[#A9B2FF]',
      labelColor: 'text-white/55',
      iconBg: 'bg-[#2E43FF] text-white',
      Icon: Activity,
    },
    {
      label: 'Customers',
      value: data?.totalUsers ?? 0,
      accent: 'border border-white/[0.12] bg-white/[0.06]',
      textColor: 'text-white',
      labelColor: 'text-white/55',
      iconBg: 'bg-white/[0.12] text-white',
      Icon: Users,
    },
  ];

  return (
    <WorkspaceShell mode="admin" breadcrumb="Admin / Overview">
      <div ref={containerRef} className="space-y-6">
        {error && (
          <div className="text-sm text-[#FF77B4] bg-[#230E18] border border-[#FF77B4]/35 rounded-2xl px-4 py-3">
            {error}
          </div>
        )}

        {/* 6 Bento Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.Icon;
            return (
              <div
                key={card.label}
                data-animate="kpi"
                className={`rounded-3xl p-4 ${card.accent}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className={`text-[11px] font-semibold uppercase tracking-wider ${card.labelColor}`}>
                    {card.label}
                  </div>
                  <span className={`grid size-7 place-items-center rounded-xl ${card.iconBg}`}>
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
                <div className={`text-2xl font-bold mt-2.5 tabular-nums ${card.textColor}`}>
                  {loading ? '—' : card.value}
                </div>
              </div>
            );
          })}
        </div>

        {/* Solid Admin Console Quick Shortcuts */}
        <div data-animate="panel" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Link
            to="/admin/change-requests"
            className="group rounded-3xl bg-[#C81E68] hover:bg-[#b0185a] p-5 text-white transition-all hover:-translate-y-0.5 flex items-center justify-between"
          >
            <div>
              <div className="text-sm font-semibold">Change Requests</div>
              <div className="text-[11px] text-white/75 mt-0.5">Review destination updates</div>
            </div>
            <Inbox className="size-5 text-[#FF77B4] group-hover:scale-110 transition-transform" />
          </Link>

          <Link
            to="/admin/batches"
            className="group rounded-3xl bg-[#2E43FF] hover:bg-[#2538db] p-5 text-white transition-all hover:-translate-y-0.5 flex items-center justify-between"
          >
            <div>
              <div className="text-sm font-semibold">Batches &amp; Export</div>
              <div className="text-[11px] text-white/75 mt-0.5">Insert sheets &amp; bundles</div>
            </div>
            <Layers className="size-5 text-[#A9B2FF] group-hover:scale-110 transition-transform" />
          </Link>

          <Link
            to="/admin/analytics"
            className="group rounded-3xl bg-[#236B4E] hover:bg-[#1d5b42] p-5 text-white transition-all hover:-translate-y-0.5 flex items-center justify-between"
          >
            <div>
              <div className="text-sm font-semibold">Scan Analytics</div>
              <div className="text-[11px] text-white/75 mt-0.5">Platform scan telemetry</div>
            </div>
            <BarChart3 className="size-5 text-[#68EF3F] group-hover:scale-110 transition-transform" />
          </Link>

          <Link
            to="/admin/templates"
            className="group rounded-3xl bg-[#B35D33] hover:bg-[#9c502b] p-5 text-white transition-all hover:-translate-y-0.5 flex items-center justify-between"
          >
            <div>
              <div className="text-sm font-semibold">Print Templates</div>
              <div className="text-[11px] text-white/75 mt-0.5">Commercial millimeter specs</div>
            </div>
            <FolderKanban className="size-5 text-[#FFB37A] group-hover:scale-110 transition-transform" />
          </Link>
        </div>

        {/* Platform Recharts Analytics Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <DailyScanTrendChart
              title="Platform Daily Scan Trends"
              data={analytics?.dailySeries ?? []}
              loading={loadingAnalytics}
              days={days}
              onDaysChange={setDays}
              headerAction={
                <Link
                  to="/admin/analytics"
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
              title="Platform Category Distribution"
              data={analytics?.byCategory ?? []}
              loading={loadingAnalytics}
              headerAction={
                <div className="hidden sm:flex items-center gap-2.5 text-xs font-medium">
                  <Link to="/admin/google-reviews" className="text-[#FFB37A] hover:underline whitespace-nowrap">
                    Reviews
                  </Link>
                  <Link to="/admin/social-media" className="text-[#A9B2FF] hover:underline whitespace-nowrap">
                    Social
                  </Link>
                  <Link to="/admin/custom-urls" className="text-[#68EF3F] hover:underline whitespace-nowrap">
                    URLs
                  </Link>
                </div>
              }
            />
          </div>
        </div>

        {/* Recent Destination Changes */}
        <div data-animate="panel" className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.12] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Recent Destination Overrides</h2>
            <Link
              to="/admin/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#68EF3F] hover:underline"
            >
              <span>Audit Logs</span>
              <ArrowRight className="size-3" />
            </Link>
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-white/50">Loading…</div>
          ) : !data || data.recentChanges.length === 0 ? (
            <div className="p-8 text-center text-xs text-white/50">
              No destination overrides recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08]">
              {data.recentChanges.map((change) => (
                <div key={change.id} className="p-4 space-y-1 hover:bg-white/[0.04] transition-colors">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <Link
                      to={`/admin/qr-codes/${change.qrCodeId}`}
                      className="font-semibold text-[#68EF3F] hover:underline"
                    >
                      QR #{change.qrCodeId}
                    </Link>
                    <span className="font-mono text-white/45 tabular-nums">
                      {new Date(change.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="text-xs text-white/75">{change.reason}</div>
                  <div className="text-[11px] font-mono text-[#58B58C] truncate">
                    → {change.newDestinationUrl}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
}
