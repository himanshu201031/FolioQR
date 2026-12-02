import { BarChart3, TrendingUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { prefersReducedMotion } from '../lib/animations.ts';
import { CATEGORY_LABELS, type QrCategory } from '../lib/validation/qr.ts';

export const CATEGORY_SOLID_COLORS: Record<QrCategory, string> = {
  google_review: '#FFB37A',
  social_media: '#A9B2FF',
  custom_url: '#68EF3F',
};

const CATEGORY_SHORT_LABELS: Record<QrCategory, string> = {
  google_review: 'Google Review',
  social_media: 'Social Media',
  custom_url: 'Custom URL',
};

const PRIMARY_TREND_COLOR = '#68EF3F';
const GRID_STROKE = 'rgba(255,255,255,0.1)';
const AXIS_TICK_COLOR = 'rgba(255,255,255,0.48)';

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return isoDate;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

interface CustomTooltipPayloadItem<T> {
  value?: number | string;
  name?: string;
  payload?: T;
}

interface TrendPoint {
  date: string;
  label: string;
  scans: number;
}

function TrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<CustomTooltipPayloadItem<TrendPoint>>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl border border-white/[0.14] bg-[#121216] px-3 py-2 shadow-xl">
      <div className="font-mono text-[11px] text-white/55">{item.date}</div>
      <div className="mt-0.5 flex items-center gap-2 text-xs font-semibold text-white tabular-nums">
        <span
          aria-hidden="true"
          className="inline-block size-2 rounded-xs"
          style={{ backgroundColor: PRIMARY_TREND_COLOR }}
        />
        <span>{item.scans} scans</span>
      </div>
    </div>
  );
}

export interface DailyScanTrendChartProps {
  data: Array<{ date: string; scans: number }>;
  loading?: boolean;
  days?: 7 | 14 | 30;
  onDaysChange?: (days: 7 | 14 | 30) => void;
  title?: string;
  subtitle?: string;
  headerAction?: ReactNode;
  height?: number;
}

export function DailyScanTrendChart({
  data,
  loading = false,
  days,
  onDaysChange,
  title = 'Daily Scan Trends',
  subtitle,
  headerAction,
  height = 250,
}: DailyScanTrendChartProps) {
  const reduceMotion = prefersReducedMotion();
  const chartData: TrendPoint[] = data.map((point) => ({
    date: point.date,
    label: formatShortDate(point.date),
    scans: point.scans,
  }));

  const totalScans = chartData.reduce((sum, p) => sum + p.scans, 0);
  const peakScans = chartData.reduce((max, p) => Math.max(max, p.scans), 0);

  return (
    <section
      data-animate="panel"
      className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/[0.12]">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#68EF3F]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">{title}</h2>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-white/50 tabular-nums">
            <span>{subtitle ?? `${totalScans} scans in window`}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-white/70">Peak {loading ? '—' : peakScans} / day</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {days !== undefined && onDaysChange && (
            <div className="flex items-center gap-1 p-1 bg-white/[0.08] border border-white/[0.12] rounded-xl">
              {([7, 14, 30] as const).map((windowDays) => (
                <button
                  key={windowDays}
                  type="button"
                  onClick={() => onDaysChange(windowDays)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    days === windowDays
                      ? 'bg-white text-[#0B0B0C]'
                      : 'text-white/60 hover:text-white'
                  }`}
                >
                  {windowDays}d
                </button>
              ))}
            </div>
          )}
          {headerAction}
        </div>
      </div>

      <div className="mt-5" style={{ height }}>
        {loading ? (
          <div className="h-full w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-xs text-white/50">
            Loading daily scan trend…
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-full w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-xs text-white/50">
            No scan trend records yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={chartData} margin={{ top: 10, right: 12, left: -16, bottom: 4 }}>
              <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                minTickGap={22}
                tick={{ fill: AXIS_TICK_COLOR, fontSize: 11, fontFamily: 'var(--font-mono)' }}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                width={42}
                tick={{ fill: AXIS_TICK_COLOR, fontSize: 11, fontFamily: 'var(--font-mono)' }}
              />
              <Tooltip
                cursor={{ stroke: 'rgba(255,255,255,0.28)', strokeWidth: 1, strokeDasharray: '4 4' }}
                content={<TrendTooltip />}
              />
              <Line
                type="monotone"
                dataKey="scans"
                stroke={PRIMARY_TREND_COLOR}
                strokeWidth={2.5}
                dot={{
                  r: 3,
                  fill: '#0B0B0C',
                  stroke: PRIMARY_TREND_COLOR,
                  strokeWidth: 2,
                }}
                activeDot={{
                  r: 5.5,
                  fill: PRIMARY_TREND_COLOR,
                  stroke: '#0B0B0C',
                  strokeWidth: 2,
                }}
                isAnimationActive={!reduceMotion}
                animationDuration={650}
                animationEasing="ease-out"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

interface CategoryChartPoint {
  category: QrCategory;
  name: string;
  codes: number;
  scans: number;
  color: string;
}

function CategoryTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<CustomTooltipPayloadItem<CategoryChartPoint>>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-xl border border-white/[0.14] bg-[#121216] px-3 py-2 shadow-xl">
      <div className="flex items-center gap-2 text-xs font-semibold text-white">
        <span
          aria-hidden="true"
          className="inline-block size-2 rounded-xs"
          style={{ backgroundColor: item.color }}
        />
        <span>{CATEGORY_LABELS[item.category]}</span>
      </div>
      <div className="mt-1 space-y-0.5 font-mono text-[11px] text-white/65 tabular-nums">
        <div>{item.codes} QR codes</div>
        <div>{item.scans} total scans</div>
      </div>
    </div>
  );
}

export interface CategoryDistributionChartProps {
  data: Array<{ category: QrCategory; codes: number; scans: number }>;
  loading?: boolean;
  title?: string;
  subtitle?: string;
  headerAction?: ReactNode;
  height?: number;
}

export function CategoryDistributionChart({
  data,
  loading = false,
  title = 'Category Distribution',
  subtitle,
  headerAction,
  height = 250,
}: CategoryDistributionChartProps) {
  const [metric, setMetric] = useState<'scans' | 'codes'>('scans');
  const reduceMotion = prefersReducedMotion();

  const chartData: CategoryChartPoint[] = data.map((row) => ({
    category: row.category,
    name: CATEGORY_SHORT_LABELS[row.category],
    codes: row.codes,
    scans: row.scans,
    color: CATEGORY_SOLID_COLORS[row.category],
  }));

  const totalValue = chartData.reduce((sum, item) => sum + item[metric], 0);

  return (
    <section
      data-animate="panel"
      className="bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/[0.12]">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#A9B2FF]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">{title}</h2>
          </div>
          <div className="mt-1 text-xs text-white/50 tabular-nums">
            {subtitle ??
              (metric === 'scans'
                ? `${totalValue} total scans across categories`
                : `${totalValue} total QR codes across categories`)}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-white/[0.08] border border-white/[0.12] rounded-xl">
            <button
              type="button"
              onClick={() => setMetric('scans')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                metric === 'scans'
                  ? 'bg-white text-[#0B0B0C]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Scans
            </button>
            <button
              type="button"
              onClick={() => setMetric('codes')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                metric === 'codes'
                  ? 'bg-white text-[#0B0B0C]'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Codes
            </button>
          </div>
          {headerAction}
        </div>
      </div>

      <div className="mt-5" style={{ height: Math.max(180, height - 40) }}>
        {loading ? (
          <div className="h-full w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-xs text-white/50">
            Loading category breakdown…
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-full w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-xs text-white/50">
            No category data available yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={chartData} margin={{ top: 10, right: 8, left: -16, bottom: 2 }}>
              <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: AXIS_TICK_COLOR, fontSize: 11 }}
              />
              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                width={42}
                tick={{ fill: AXIS_TICK_COLOR, fontSize: 11, fontFamily: 'var(--font-mono)' }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.06)' }}
                content={<CategoryTooltip />}
              />
              <Bar
                dataKey={metric}
                radius={[8, 8, 0, 0]}
                maxBarSize={54}
                isAnimationActive={!reduceMotion}
                animationDuration={600}
                animationEasing="ease-out"
              >
                {chartData.map((entry) => (
                  <Cell key={entry.category} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {!loading && chartData.length > 0 && (
        <div className="mt-3 pt-3 border-t border-white/[0.1] flex flex-wrap items-center justify-between gap-2 text-xs text-white/60 tabular-nums">
          {chartData.map((row) => (
            <div key={row.category} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="inline-block size-2 rounded-xs shrink-0"
                style={{ backgroundColor: row.color }}
              />
              <span className="font-medium text-white/85">{row.name}</span>
              <span className="text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-white/60">
                {metric === 'scans' ? `${row.scans} scans` : `${row.codes} codes`}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
