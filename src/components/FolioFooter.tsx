import { gsap } from 'gsap';
import { ArrowUpRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

const CROWD_SPRITE_SRC =
  'https://cdn.21st.dev/assets/localized/abdb8990a7bef8c2f5af3e45f0a3c969c4b0603fba8be92e81347de4ea4e1ed7.png';

export interface CrowdCanvasProps {
  src?: string;
  rows?: number;
  cols?: number;
  className?: string;
}

interface StageSize {
  width: number;
  height: number;
}

interface WalkProps {
  startX: number;
  startY: number;
  endX: number;
}

interface Peep {
  image: CanvasImageSource;
  rect: [number, number, number, number];
  width: number;
  height: number;
  x: number;
  y: number;
  anchorY: number;
  scaleX: number;
  walk: gsap.core.Timeline | null;
  setRect: (rect: [number, number, number, number]) => void;
  render: (ctx: CanvasRenderingContext2D) => void;
}

/**
 * Generates an offscreen vector sprite sheet as a resilient fallback if the external
 * crowd sprite sheet is unavailable or blocked.
 */
function createFallbackSpriteSheet(rows: number, cols: number): HTMLCanvasElement {
  const cellW = 110;
  const cellH = 210;
  const sheet = document.createElement('canvas');
  sheet.width = rows * cellW;
  sheet.height = cols * cellH;
  const sctx = sheet.getContext('2d');
  if (!sctx) return sheet;

  const coats = ['#1F1F27', '#2E43FF', '#236B4E', '#B35D33', '#2E2E3A', '#3B3B49'];
  const pants = ['#272732', '#3A3A4A', '#1B1B24'];

  for (let r = 0; r < cols; r++) {
    for (let c = 0; c < rows; c++) {
      const idx = r * rows + c;
      const ox = c * cellW + cellW / 2;
      const oy = r * cellH + cellH - 12;
      const coat = coats[idx % coats.length];
      const pant = pants[idx % pants.length];
      const hScale = 0.88 + ((idx % 5) * 0.04);

      sctx.save();
      sctx.translate(ox, oy);
      sctx.scale(hScale, hScale);

      // Legs
      sctx.strokeStyle = pant;
      sctx.lineWidth = 8;
      sctx.lineCap = 'round';
      sctx.beginPath();
      sctx.moveTo(-6, -54);
      sctx.lineTo(-10, -4);
      sctx.moveTo(6, -54);
      sctx.lineTo(11, -4);
      sctx.stroke();

      // Torso
      sctx.fillStyle = coat;
      sctx.strokeStyle = 'rgba(255,255,255,0.16)';
      sctx.lineWidth = 1.5;
      sctx.beginPath();
      sctx.roundRect(-16, -112, 32, 62, 10);
      sctx.fill();
      sctx.stroke();

      // Head
      sctx.fillStyle = '#F3F4F6';
      sctx.strokeStyle = '#0B0B0C';
      sctx.lineWidth = 2.5;
      sctx.beginPath();
      sctx.arc(0, -130, 14, 0, Math.PI * 2);
      sctx.fill();
      sctx.stroke();

      // Handheld phone / QR card prop on alternating walkers
      if (idx % 3 === 0) {
        sctx.fillStyle = '#68EF3F';
        sctx.strokeStyle = '#0B0B0C';
        sctx.lineWidth = 2;
        sctx.fillRect(14, -96, 12, 16);
        sctx.strokeRect(14, -96, 12, 16);
      }

      sctx.restore();
    }
  }

  return sheet;
}

export function CrowdCanvas({
  src = CROWD_SPRITE_SRC,
  rows = 15,
  cols = 7,
  className = 'absolute inset-0 h-full w-full',
}: CrowdCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cancelled = false;
    let isVisible = true;
    let tickerActive = false;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const randomRange = (min: number, max: number) => min + Math.random() * (max - min);
    const randomIndex = <T,>(array: T[]) => (randomRange(0, array.length) | 0);
    const removeFromArray = <T,>(array: T[], i: number) => array.splice(i, 1)[0];
    const removeItemFromArray = <T,>(array: T[], item: T) => {
      const idx = array.indexOf(item);
      if (idx !== -1) removeFromArray(array, idx);
    };
    const removeRandomFromArray = <T,>(array: T[]) =>
      removeFromArray(array, randomIndex(array));
    const getRandomFromArray = <T,>(array: T[]) => array[randomIndex(array)];

    const easeInPower2 = gsap.parseEase('power2.in');

    const resetPeep = ({ stage, peep }: { stage: StageSize; peep: Peep }): WalkProps => {
      const direction = Math.random() > 0.5 ? 1 : -1;
      const offsetY = 100 - 250 * easeInPower2(Math.random());
      const startY = stage.height - peep.height + offsetY;
      let startX: number;
      let endX: number;

      if (direction === 1) {
        startX = -peep.width;
        endX = stage.width;
        peep.scaleX = 1;
      } else {
        startX = stage.width + peep.width;
        endX = 0;
        peep.scaleX = -1;
      }

      peep.x = startX;
      peep.y = startY;
      peep.anchorY = startY;

      return { startX, startY, endX };
    };

    const normalWalk = ({ peep, props }: { peep: Peep; props: WalkProps }) => {
      const { startY, endX } = props;
      const xDuration = 10;
      const yDuration = 0.25;

      const tl = gsap.timeline();
      tl.timeScale(randomRange(0.5, 1.5));
      tl.to(
        peep,
        {
          duration: xDuration,
          x: endX,
          ease: 'none',
        },
        0,
      );
      tl.to(
        peep,
        {
          duration: yDuration,
          repeat: xDuration / yDuration,
          yoyo: true,
          y: startY - 10,
        },
        0,
      );

      return tl;
    };

    const walks = [normalWalk];

    const createPeep = ({
      image,
      rect,
    }: {
      image: CanvasImageSource;
      rect: [number, number, number, number];
    }): Peep => {
      const peep: Peep = {
        image,
        rect: [0, 0, 0, 0],
        width: 0,
        height: 0,
        x: 0,
        y: 0,
        anchorY: 0,
        scaleX: 1,
        walk: null,
        setRect: (nextRect) => {
          peep.rect = nextRect;
          peep.width = nextRect[2];
          peep.height = nextRect[3];
        },
        render: (context) => {
          context.save();
          context.translate(peep.x, peep.y);
          context.scale(peep.scaleX, 1);
          context.drawImage(
            peep.image,
            peep.rect[0],
            peep.rect[1],
            peep.rect[2],
            peep.rect[3],
            0,
            0,
            peep.width,
            peep.height,
          );
          context.restore();
        },
      };

      peep.setRect(rect);
      return peep;
    };

    const stage: StageSize = { width: 0, height: 0 };
    const allPeeps: Peep[] = [];
    const availablePeeps: Peep[] = [];
    const crowd: Peep[] = [];

    const createPeeps = (source: CanvasImageSource, width: number, height: number) => {
      allPeeps.length = 0;
      const total = rows * cols;
      const rectWidth = width / rows;
      const rectHeight = height / cols;

      for (let i = 0; i < total; i++) {
        allPeeps.push(
          createPeep({
            image: source,
            rect: [
              (i % rows) * rectWidth,
              ((i / rows) | 0) * rectHeight,
              rectWidth,
              rectHeight,
            ],
          }),
        );
      }
    };

    const removePeepFromCrowd = (peep: Peep) => {
      removeItemFromArray(crowd, peep);
      availablePeeps.push(peep);
    };

    const addPeepToCrowd = (): Peep => {
      const peep = removeRandomFromArray(availablePeeps);
      const walk = getRandomFromArray(walks)({
        peep,
        props: resetPeep({ peep, stage }),
      }).eventCallback('onComplete', () => {
        if (cancelled) return;
        removePeepFromCrowd(peep);
        addPeepToCrowd();
      });

      peep.walk = walk;
      crowd.push(peep);
      crowd.sort((a, b) => a.anchorY - b.anchorY);
      return peep;
    };

    const initCrowd = () => {
      while (availablePeeps.length) {
        const added = addPeepToCrowd();
        added.walk?.progress(Math.random());
        if (prefersReducedMotion) {
          added.walk?.pause();
        }
      }
    };

    const render = () => {
      if (!canvas || cancelled) return;
      const dpr = window.devicePixelRatio || 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(dpr, dpr);
      for (const peep of crowd) {
        peep.render(ctx);
      }
      ctx.restore();
    };

    const resize = () => {
      if (!canvas || cancelled || allPeeps.length === 0) return;
      const nextWidth = canvas.clientWidth;
      const nextHeight = canvas.clientHeight;
      if (nextWidth === 0 || nextHeight === 0) return;

      const dpr = window.devicePixelRatio || 1;
      stage.width = nextWidth;
      stage.height = nextHeight;
      canvas.width = nextWidth * dpr;
      canvas.height = nextHeight * dpr;

      for (const peep of crowd) {
        peep.walk?.kill();
        peep.walk = null;
      }

      crowd.length = 0;
      availablePeeps.length = 0;
      availablePeeps.push(...allPeeps);

      initCrowd();
      if (prefersReducedMotion) {
        render();
      }
    };

    const startTicker = () => {
      if (prefersReducedMotion || tickerActive) return;
      gsap.ticker.add(render);
      tickerActive = true;
    };

    const stopTicker = () => {
      if (!tickerActive) return;
      gsap.ticker.remove(render);
      tickerActive = false;
    };

    const bootstrapWithSource = (source: CanvasImageSource, width: number, height: number) => {
      if (cancelled) return;
      createPeeps(source, width, height);
      resize();
      if (isVisible) {
        startTicker();
      } else {
        render();
      }
    };

    const img = document.createElement('img');
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      bootstrapWithSource(img, img.naturalWidth, img.naturalHeight);
    };
    img.onerror = () => {
      const fallback = createFallbackSpriteSheet(rows, cols);
      bootstrapWithSource(fallback, fallback.width, fallback.height);
    };
    img.src = src;

    let lastWidth = 0;
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.round(entry.contentRect.width);
      if (w !== lastWidth && w > 0) {
        lastWidth = w;
        resize();
      }
    });
    resizeObserver.observe(canvas);

    const visibilityObserver = new IntersectionObserver(
      ([entry]) => {
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible) {
          crowd.forEach((p) => !prefersReducedMotion && p.walk?.resume());
          startTicker();
        } else {
          crowd.forEach((p) => p.walk?.pause());
          stopTicker();
        }
      },
      { rootMargin: '80px' },
    );
    visibilityObserver.observe(canvas);

    return () => {
      cancelled = true;
      img.onload = null;
      img.onerror = null;
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      stopTicker();
      for (const peep of crowd) {
        peep.walk?.kill();
        peep.walk = null;
      }
    };
  }, [src, rows, cols]);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}

export interface FolioFooterProps {
  isSignedIn: boolean;
  workspacePath: string;
}

export function FolioFooter({ isSignedIn, workspacePath }: FolioFooterProps) {
  return (
    <footer className="relative overflow-x-clip border-t border-white/[0.12] bg-black text-white">
      {/* Editorial Header Band */}
      <div className="folio-frame relative z-10 mx-auto max-w-7xl pt-14 pb-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12 md:items-end">
          <div className="md:col-span-6">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-white"
            >
              <span>FolioQR</span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/60">
              Built for real-world counters, restaurant tables, storefronts, and packaging where every scan matters and physical artwork shouldn&apos;t require a reprint.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="grid grid-cols-2 gap-6 text-sm sm:grid-cols-3 md:col-span-6"
          >
            <div className="space-y-2.5">
              <div className="text-xs font-semibold tracking-wider text-white/40 uppercase">
                Platform
              </div>
              <ul className="space-y-2 text-white/65">
                <li>
                  <a href="#categories" className="hover:text-[#68EF3F] transition-colors">
                    QR Categories
                  </a>
                </li>
                <li>
                  <a href="#lifecycle" className="hover:text-[#68EF3F] transition-colors">
                    Activation Lock
                  </a>
                </li>
                <li>
                  <a href="#print-standards" className="hover:text-[#68EF3F] transition-colors">
                    Print Specs
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold tracking-wider text-white/40 uppercase">
                Actions
              </div>
              <ul className="space-y-2 text-white/65">
                <li>
                  <a href="#claim-code" className="hover:text-[#68EF3F] transition-colors">
                    Activate Printed QR
                  </a>
                </li>
                <li>
                  <Link
                    to={isSignedIn ? workspacePath : '/login'}
                    className="inline-flex items-center gap-1 hover:text-[#68EF3F] transition-colors"
                  >
                    <span>{isSignedIn ? 'Open Workspace' : 'Account Sign In'}</span>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </li>
                {!isSignedIn && (
                  <li>
                    <Link
                      to="/signup"
                      className="inline-flex items-center gap-1 hover:text-[#68EF3F] transition-colors"
                    >
                      <span>Create Account</span>
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </li>
                )}
              </ul>
            </div>

            <div className="col-span-2 space-y-2.5 sm:col-span-1">
              <div className="text-xs font-semibold tracking-wider text-white/40 uppercase">
                Architecture
              </div>
              <p className="text-xs leading-relaxed text-white/55">
                Shared <span className="font-mono text-[#68EF3F]">/q/[code]</span> HTTP 307 resolver, scrypt-hashed secrets, and millimeter-exact PDF exports.
              </p>
            </div>
          </nav>
        </div>
      </div>

      {/* Animated Crowd Canvas Footer Stage */}
      <div className="relative h-[300px] w-full overflow-hidden border-t border-white/[0.08] sm:h-[360px] lg:h-[400px]">
        {/* Vertical editorial lead-in hairline */}
        <div className="pointer-events-none absolute top-5 left-1/2 z-10 grid -translate-x-1/2 content-start justify-items-center text-center">
          <span className="relative text-[11px] font-medium tracking-[0.18em] text-white/50 uppercase after:absolute after:top-full after:left-1/2 after:mt-2 after:h-12 after:w-px after:-translate-x-1/2 after:bg-[#68EF3F] after:content-['']">
            Built for everyday scanners
          </span>
        </div>

        <CrowdCanvas className="absolute inset-x-0 bottom-0 h-full w-full" />
      </div>

      {/* Bottom Legal Bar */}
      <div className="relative z-10 border-t border-white/[0.12] bg-[#070709]/95 backdrop-blur-xs">
        <div className="folio-frame mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 py-4 text-xs text-white/50 sm:flex-row">
          <div>© {new Date().getFullYear()} FolioQR. Dynamic QR Code &amp; Print Platform.</div>
          <div className="flex items-center gap-4">
            <a href="#top" className="hover:text-white transition-colors">
              Back to top
            </a>
            <span aria-hidden="true" className="text-white/25">
              ·
            </span>
            <Link to={isSignedIn ? workspacePath : '/login'} className="hover:text-white transition-colors">
              {isSignedIn ? 'Workspace' : 'Sign In'}
            </Link>
            {!isSignedIn && (
              <>
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <Link to="/signup" className="hover:text-[#68EF3F] transition-colors">
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}

export default FolioFooter;
