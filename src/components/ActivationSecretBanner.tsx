import { Check, Copy, KeyRound, X } from 'lucide-react';
import { useState } from 'react';

export function ActivationSecretBanner(props: {
  publicCode: string;
  activationSecret: string;
  onDismiss: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(props.activationSecret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      role="status"
      className="bg-[#1C1410] border border-[#FFB37A]/35 rounded-3xl p-5 flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <KeyRound className="w-5 h-5 text-[#FFB37A] mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <h3 className="text-sm font-semibold text-white">
              One-Time Activation Code for {props.publicCode}
            </h3>
            <p className="text-sm text-white/65 mt-1">
              Deliver this secret separately from the printed QR code (for example on a package insert). Only a cryptographic hash is stored in the database; this code cannot be viewed again once dismissed.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={props.onDismiss}
          aria-label="Dismiss activation code notice"
          className="text-white/55 hover:text-white p-1 rounded-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 bg-black/60 border border-white/[0.12] rounded-xl px-4 py-3">
        <code className="font-mono text-base font-semibold tracking-wider text-[#68EF3F] select-all">
          {props.activationSecret}
        </code>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copied' : 'Copy Code'}</span>
        </button>
      </div>
    </div>
  );
}
