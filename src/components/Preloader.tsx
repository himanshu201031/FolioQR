import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

const BOOT_SESSION_KEY = 'folioqr:booted';

function shouldSkipPreloader(pathname: string): boolean {
  if (pathname.startsWith('/q/') || pathname.startsWith('/activate/')) {
    return true;
  }
  try {
    return window.sessionStorage.getItem(BOOT_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function Preloader() {
  const reduceMotion = useReducedMotion() ?? false;
  const [phase, setPhase] = useState<'loading' | 'fading' | 'done'>(() => {
    if (typeof window === 'undefined') return 'done';
    return shouldSkipPreloader(window.location.pathname) ? 'done' : 'loading';
  });
  const [progress, setProgress] = useState<number>(reduceMotion ? 100 : 28);

  useEffect(() => {
    if (phase !== 'loading') return;

    let cancelled = false;
    let fadeTimer: number | undefined;
    let doneTimer: number | undefined;

    try {
      window.sessionStorage.setItem(BOOT_SESSION_KEY, '1');
    } catch {
      // ignore storage errors in private browsing
    }

    const finishPreloader = () => {
      if (cancelled) return;
      setProgress(100);
      fadeTimer = window.setTimeout(() => {
        if (cancelled) return;
        setPhase('fading');
        doneTimer = window.setTimeout(() => {
          if (!cancelled) setPhase('done');
        }, reduceMotion ? 60 : 180);
      }, reduceMotion ? 20 : 60);
    };

    if (reduceMotion) {
      const quickTimer = window.setTimeout(finishPreloader, 50);
      return () => {
        cancelled = true;
        window.clearTimeout(quickTimer);
        if (fadeTimer) window.clearTimeout(fadeTimer);
        if (doneTimer) window.clearTimeout(doneTimer);
      };
    }

    const step1 = window.setTimeout(() => !cancelled && setProgress(68), 60);
    const step2 = window.setTimeout(() => !cancelled && setProgress(90), 140);

    const fontsReady =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready.catch(() => undefined)
        : Promise.resolve();

    const maxCap = new Promise<void>((resolve) => window.setTimeout(resolve, 220));

    Promise.race([fontsReady, maxCap]).then(() => {
      finishPreloader();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(step1);
      window.clearTimeout(step2);
      if (fadeTimer) window.clearTimeout(fadeTimer);
      if (doneTimer) window.clearTimeout(doneTimer);
    };
  }, [phase, reduceMotion]);

  if (phase === 'done') return null;

  const isFading = phase === 'fading';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading FolioQR"
      aria-hidden={isFading}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-black px-6 transition-opacity duration-200 ease-out ${
        isFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-[320px] rounded-2xl border border-white/10 bg-[#0B0B0D] p-7 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-[#68EF3F]/45 bg-[#121412]">
              <svg
                width="26"
                height="26"
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
                className="text-white"
              >
                <rect x="2" y="2" width="9" height="9" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
                <rect x="5" y="5" width="3" height="3" fill="#68EF3F" />
                <rect x="17" y="2" width="9" height="9" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
                <rect x="20" y="5" width="3" height="3" fill="#68EF3F" />
                <rect x="2" y="17" width="9" height="9" rx="1.5" stroke="currentColor" strokeWidth="2.2" />
                <rect x="5" y="20" width="3" height="3" fill="#68EF3F" />
                <rect x="17" y="17" width="4" height="4" fill="#68EF3F" />
                <rect x="23" y="17" width="3" height="3" fill="currentColor" />
                <rect x="17" y="23" width="3" height="3" fill="currentColor" />
                <rect x="22" y="22" width="4" height="4" fill="#68EF3F" />
              </svg>
            </div>
            <div>
              <div className="font-display text-lg font-bold tracking-tight text-white">
                Folio<span className="text-[#68EF3F]">QR</span>
              </div>
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
                Dynamic Routing
              </div>
            </div>
          </div>

          <span className="font-mono text-sm font-semibold tabular-nums text-[#68EF3F]">
            {progress}%
          </span>
        </div>

        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-[#1C1C22]">
          <div
            className="h-full w-full origin-left rounded-full bg-[#68EF3F] transition-transform duration-150 ease-out"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-white/45">
          <span>Preparing print &amp; QR studio</span>
          <span className="font-mono text-white/60">HTTPS</span>
        </div>
      </div>
    </div>
  );
}
