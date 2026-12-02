import { Lottie, type LottieHandle } from 'lottie-react';
import { QrCode } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import { createQrScannerAnimationData } from '../lib/qrScannerLottie.ts';

export interface QrScannerLottieProps {
  /** 'overlay' places only the Lottie scan reticle over an existing QR image; 'emblem' renders a compact QR badge underneath. */
  mode?: 'overlay' | 'emblem';
  accentColor?: string;
  className?: string;
}

export function QrScannerLottie({
  mode = 'overlay',
  accentColor = '#68EF3F',
  className = '',
}: QrScannerLottieProps) {
  const lottieRef = useRef<LottieHandle>(null);
  const reduceMotion = useReducedMotion() ?? false;

  const animationData = useMemo(
    () => createQrScannerAnimationData(accentColor),
    [accentColor],
  );

  useEffect(() => {
    if (reduceMotion) {
      lottieRef.current?.seek(58);
      lottieRef.current?.pause();
    }
  }, [reduceMotion, animationData]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none ${
        mode === 'emblem'
          ? 'relative grid place-items-center bg-[#0E0E12] border border-white/[0.14] rounded-2xl'
          : 'absolute inset-0'
      } ${className}`}
    >
      {mode === 'emblem' && (
        <QrCode className="size-8 text-white" strokeWidth={1.6} aria-hidden="true" />
      )}
      <Lottie
        lottieRef={lottieRef}
        src={animationData}
        loop={!reduceMotion}
        autoplay={!reduceMotion}
        className="pointer-events-none absolute inset-0 size-full"
      />
    </div>
  );
}
