import { AlertCircle, Archive, Ban, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import type { QrStatus } from '../lib/validation/qr.ts';

const STATUS_META: Record<
  QrStatus,
  { label: string; colorClass: string; Icon: typeof CheckCircle2 }
> = {
  active: {
    label: 'Active',
    colorClass: 'text-[#58B58C]',
    Icon: CheckCircle2,
  },
  unconfigured: {
    label: 'Unconfigured',
    colorClass: 'text-[#FFB37A]',
    Icon: Clock,
  },
  unclaimed: {
    label: 'Unclaimed',
    colorClass: 'text-[#FFB37A]',
    Icon: Clock,
  },
  disabled: {
    label: 'Disabled',
    colorClass: 'text-[#FF77B4]',
    Icon: AlertCircle,
  },
  revoked: {
    label: 'Revoked',
    colorClass: 'text-[#FF77B4]',
    Icon: Ban,
  },
  expired: {
    label: 'Expired',
    colorClass: 'text-[#FFB37A]',
    Icon: ShieldAlert,
  },
  archived: {
    label: 'Archived',
    colorClass: 'text-white/50',
    Icon: Archive,
  },
};

export function StatusText({ status }: { status: QrStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.unconfigured;
  const Icon = meta.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}
