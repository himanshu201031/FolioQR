import { Loader2 } from 'lucide-react';

export function RouteSpinner({ label = 'Loading workspace…' }: { label?: string }) {
  return (
    <div className="min-h-screen bg-black flex items-center justify-center text-sm text-white/60 gap-2">
      <Loader2 className="w-4 h-4 animate-spin text-[#68EF3F]" />
      <span>{label}</span>
    </div>
  );
}
