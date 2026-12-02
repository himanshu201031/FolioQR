import { Archive, Ban, CheckCircle2, Clock, PauseCircle, ShieldAlert } from 'lucide-react';
import type { QrStatus } from '../lib/validation/qr.ts';

interface StatusVisualMeta {
  primaryLabel: string;
  secondaryLabel?: string;
  description: string;
  iconBoxClass: string;
  primaryTextClass: string;
  Icon: typeof CheckCircle2;
}

const INDICATOR_META: Record<QrStatus, StatusVisualMeta> = {
  active: {
    primaryLabel: 'Active',
    description: 'Active — resolving live scans',
    iconBoxClass: 'bg-[#2B7A5B] text-white',
    primaryTextClass: 'text-[#58B58C]',
    Icon: CheckCircle2,
  },
  unconfigured: {
    primaryLabel: 'Inactive',
    secondaryLabel: 'Unconfigured',
    description: 'Inactive — awaiting initial destination setup',
    iconBoxClass: 'bg-[#C2683A] text-white',
    primaryTextClass: 'text-[#FFB37A]',
    Icon: Clock,
  },
  unclaimed: {
    primaryLabel: 'Inactive',
    secondaryLabel: 'Unclaimed',
    description: 'Inactive — awaiting business claim',
    iconBoxClass: 'bg-[#C2683A] text-white',
    primaryTextClass: 'text-[#FFB37A]',
    Icon: Clock,
  },
  disabled: {
    primaryLabel: 'Inactive',
    secondaryLabel: 'Disabled',
    description: 'Inactive — redirects paused',
    iconBoxClass: 'bg-[#C81E68] text-white',
    primaryTextClass: 'text-[#FF77B4]',
    Icon: PauseCircle,
  },
  revoked: {
    primaryLabel: 'Revoked',
    description: 'Revoked — permanently deactivated',
    iconBoxClass: 'bg-[#C81E68] text-white',
    primaryTextClass: 'text-[#FF77B4]',
    Icon: Ban,
  },
  expired: {
    primaryLabel: 'Expired',
    description: 'Expired — validity window ended',
    iconBoxClass: 'bg-white/[0.14] text-white/80',
    primaryTextClass: 'text-[#FFB37A]',
    Icon: ShieldAlert,
  },
  archived: {
    primaryLabel: 'Archived',
    description: 'Archived — retired from active rotation',
    iconBoxClass: 'bg-white/[0.14] text-white/80',
    primaryTextClass: 'text-white/65',
    Icon: Archive,
  },
};

export function QrStatusIndicator({
  status,
  showSubstate = true,
}: {
  status: QrStatus;
  showSubstate?: boolean;
}) {
  const meta = INDICATOR_META[status] ?? INDICATOR_META.unconfigured;
  const Icon = meta.Icon;

  return (
    <span
      title={meta.description}
      aria-label={meta.description}
      className="inline-flex items-center gap-2 whitespace-nowrap"
    >
      <span
        className={`grid size-5 shrink-0 place-items-center rounded-md ${meta.iconBoxClass}`}
      >
        <Icon className="size-3.5" strokeWidth={2.1} aria-hidden="true" />
      </span>
      <span className="inline-flex items-baseline gap-1.5 text-xs leading-none">
        <span className={`font-semibold ${meta.primaryTextClass}`}>{meta.primaryLabel}</span>
        {showSubstate && meta.secondaryLabel && (
          <>
            <span className="text-white/25" aria-hidden="true">
              ·
            </span>
            <span className="font-normal text-white/50">{meta.secondaryLabel}</span>
          </>
        )}
      </span>
    </span>
  );
}
