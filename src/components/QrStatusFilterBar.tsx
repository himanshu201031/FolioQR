import { Archive, CheckCircle2, Layers, PauseCircle } from 'lucide-react';
import type { QrStatusFilter } from '../lib/validation/qr.ts';

export interface QrStatusCounts {
  all: number;
  active: number;
  inactive: number;
  archived: number;
}

const FILTER_OPTIONS: Array<{
  key: QrStatusFilter;
  label: string;
  activeIconClass: string;
  inactiveIconClass: string;
  Icon: typeof CheckCircle2;
}> = [
  {
    key: 'all',
    label: 'All',
    activeIconClass: 'text-[#0B0B0C]',
    inactiveIconClass: 'text-white/55',
    Icon: Layers,
  },
  {
    key: 'active',
    label: 'Active',
    activeIconClass: 'text-[#2B7A5B]',
    inactiveIconClass: 'text-[#58B58C]',
    Icon: CheckCircle2,
  },
  {
    key: 'inactive',
    label: 'Inactive',
    activeIconClass: 'text-[#C2683A]',
    inactiveIconClass: 'text-[#FFB37A]',
    Icon: PauseCircle,
  },
  {
    key: 'archived',
    label: 'Archived',
    activeIconClass: 'text-zinc-600',
    inactiveIconClass: 'text-white/45',
    Icon: Archive,
  },
];

export function QrStatusFilterBar({
  value,
  onChange,
  counts,
}: {
  value: QrStatusFilter;
  onChange: (next: QrStatusFilter) => void;
  counts?: QrStatusCounts;
}) {
  return (
    <div
      role="tablist"
      aria-label="Filter QR codes by status"
      className="inline-flex flex-wrap items-center gap-1 p-1 bg-white/[0.08] border border-white/[0.12] rounded-xl"
    >
      {FILTER_OPTIONS.map((option) => {
        const selected = value === option.key;
        const Icon = option.Icon;
        const count = counts?.[option.key];

        return (
          <button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
              selected
                ? 'bg-white text-[#0B0B0C] font-semibold'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <Icon
              className={`size-3.5 shrink-0 ${
                selected ? option.activeIconClass : option.inactiveIconClass
              }`}
              aria-hidden="true"
            />
            <span>{option.label}</span>
            {counts !== undefined && (
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  selected ? 'text-[#0B0B0C]/70' : 'text-white/40'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
