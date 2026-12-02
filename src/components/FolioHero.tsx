import { AnimatePresence as FramerAnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  FileCheck2,
  FileDown,
  History,
  Inbox,
  KeyRound,
  Layers,
  Link2,
  Lock,
  Menu,
  MousePointer2,
  Printer,
  QrCode,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  LazyMotion,
  animate,
  domAnimation,
  m,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type SVGProps,
} from 'react';
import { Link } from 'react-router-dom';

function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

// ───── Shared Isometric Geometry ─────
const ISO_X = 0.866;
const ISO_Y = 0.5;
const CX = 500;
const CY = 500;
const RING_FLATTEN = 0.57;
const RING_RX = [400, 530] as const;
const ARTBOARD = 1000;
const COBALT = '#4FD128';
const COBALT_BRIGHT = '#68EF3F';

type SlabType = {
  half: number;
  radius: number;
  top: number;
  depth: number;
};

const BASE: SlabType = { half: 168, radius: 40, top: 475, depth: 34 };
const SEAM_GAP = 9;
const MID: SlabType = { half: 151, radius: 36, top: BASE.top - SEAM_GAP - 28, depth: 28 };
const CAP: SlabType = { half: 101, radius: 28, top: MID.top - 14, depth: 14 };

type Point = [number, number];

const round = (n: number) => Math.round(n * 100) / 100;

const project = (x: number, y: number, cx = CX, cy = CY): Point => [
  cx + (x - y) * ISO_X,
  cy + (x + y) * ISO_Y,
];

const footprint = (half: number, radius: number, steps = 14): Point[] => {
  const r = Math.min(radius, half);
  const c = half - r;
  const corners: [number, number, number][] = [
    [c, c, 0],
    [-c, c, 90],
    [-c, -c, 180],
    [c, -c, 270],
  ];
  const pts: Point[] = [];
  for (const [ox, oy, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = ((start + (90 * i) / steps) * Math.PI) / 180;
      pts.push([ox + r * Math.cos(a), oy + r * Math.sin(a)]);
    }
  }
  return pts;
};

const toPath = (pts: Point[]) =>
  `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`;

const topPath = (slab: SlabType, inset = 0, cx = CX, dy = 0) => {
  const half = slab.half - inset;
  const radius = Math.max(slab.radius - inset, 1);
  return toPath(footprint(half, radius).map(([x, y]) => project(x, y, cx, slab.top + dy)));
};

const hull = (points: Point[]): Point[] => {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Point, a: Point, b: Point) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list: Point[]) => {
    const out: Point[] = [];
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) {
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...build(pts), ...build([...pts].reverse())];
};

const bodyPath = (slab: SlabType, inset = 0) => {
  const half = slab.half - inset;
  const radius = Math.max(slab.radius - inset, 1);
  const outline = footprint(half, radius);
  const upper = outline.map(([x, y]) => project(x, y, CX, slab.top));
  const lower = outline.map(([x, y]) => project(x, y, CX, slab.top + slab.depth));
  return toPath(hull([...upper, ...lower]));
};

const facePoint = (slab: SlabType, side: 'left' | 'right', u: number, v: number): Point => {
  const { half, top, depth } = slab;
  if (side === 'left') {
    const [x, y] = project(-half + 2 * half * u, half, CX, top);
    return [x, y + depth * v];
  }
  const [x, y] = project(half, half - 2 * half * u, CX, top);
  return [x, y + depth * v];
};

const FACE_MATRIX = {
  left: `${ISO_X} ${ISO_Y} 0 1`,
  right: `${ISO_X} ${-ISO_Y} 0 1`,
  top: `${ISO_X} ${ISO_Y} ${-ISO_X} ${ISO_Y}`,
};

const ringPoint = (rx: number, angleDeg: number): Point => {
  const a = (angleDeg * Math.PI) / 180;
  return [round(CX + rx * Math.cos(a)), round(CY + rx * RING_FLATTEN * Math.sin(a))];
};

const ringPath = (rx: number) => {
  const ry = rx * RING_FLATTEN;
  return `M${CX + rx} ${CY}A${rx} ${ry} 0 1 1 ${CX - rx} ${CY}A${rx} ${ry} 0 1 1 ${CX + rx} ${CY}Z`;
};

// ───── FolioQR Geometric Emblem (3 finder squares + anchor dot) ─────
const QrFinderSquares = ({
  fill,
  stroke,
}: {
  fill: string;
  stroke?: string;
}) => (
  <>
    {/* Top-left finder */}
    <rect
      x="-22"
      y="-22"
      width="18"
      height="18"
      rx="3.5"
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 0.65 : undefined}
    />
    {/* Top-right finder */}
    <rect
      x="4"
      y="-22"
      width="18"
      height="18"
      rx="3.5"
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 0.65 : undefined}
    />
    {/* Bottom-left finder */}
    <rect
      x="-22"
      y="4"
      width="18"
      height="18"
      rx="3.5"
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 0.65 : undefined}
    />
    {/* Bottom-right dynamic data modules */}
    <rect
      x="4"
      y="4"
      width="8"
      height="8"
      rx="2"
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 0.5 : undefined}
    />
    <rect
      x="14"
      y="14"
      width="8"
      height="8"
      rx="2"
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 0.5 : undefined}
    />
    <rect
      x="14"
      y="4"
      width="8"
      height="8"
      rx="2"
      fill={fill}
      stroke={stroke}
      strokeWidth={stroke ? 0.5 : undefined}
      opacity={fill === 'none' ? 1 : 0.72}
    />
  </>
);

const FolioQrMark = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="-26 -26 52 52" aria-hidden {...props}>
    <QrFinderSquares fill="#68EF3F" />
  </svg>
);

// ───── Core SVG Parts ─────
type FaceProps = { slab: SlabType; side: 'left' | 'right'; u: number; v: number };

const FaceMark = ({
  slab,
  side,
  u,
  v,
  w,
  h,
  fill,
  glow,
  blurSmId,
}: FaceProps & { w: number; h: number; fill: string; glow?: boolean; blurSmId: string }) => {
  const [x, y] = facePoint(slab, side, u, v);
  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) matrix(${FACE_MATRIX[side]} 0 0)`}>
      {glow && (
        <rect
          x={-w / 2 - 2}
          y={-h / 2 - 3}
          width={w + 4}
          height={h + 6}
          rx={h}
          fill={fill}
          filter={`url(#${blurSmId})`}
          opacity="0.78"
        />
      )}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={fill} />
    </g>
  );
};

const PanelLine = ({
  slab,
  side,
  v,
  from = 0.14,
  to = 0.86,
}: {
  slab: SlabType;
  side: 'left' | 'right';
  v: number;
  from?: number;
  to?: number;
}) => {
  const [x1, y1] = facePoint(slab, side, from, v);
  const [x2, y2] = facePoint(slab, side, to, v);
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.18)" strokeWidth="0.9" opacity="0.65" />;
};

const Fastener = ({
  slab,
  x,
  y,
}: {
  slab: SlabType;
  x: number;
  y: number;
}) => {
  const [px, py] = project(x, y, CX, slab.top);
  return (
    <g transform={`translate(${px.toFixed(2)} ${py.toFixed(2)}) matrix(${FACE_MATRIX.top} 0 0)`}>
      <circle r="6.5" fill="#262630" stroke="#3F3F4E" strokeWidth="1" />
    </g>
  );
};

const SlabBody = ({
  slab,
}: {
  slab: SlabType;
}) => (
  <g>
    <path d={bodyPath(slab)} fill="#181820" />
    <path d={bodyPath(slab)} fill="none" stroke="#2E2E3A" strokeWidth="1" opacity="0.95" />
  </g>
);

const SlabTop = ({
  slab,
  groove,
}: {
  slab: SlabType;
  groove?: number;
}) => (
  <g>
    <path d={topPath(slab)} fill="#111116" stroke="#2E2E3A" strokeWidth="1" />
    <path d={topPath(slab, 4.5)} fill="#1A1A22" stroke="#2D2D38" strokeWidth="1" opacity="1" />
    {groove !== undefined && (
      <path d={topPath(slab, groove)} fill="none" stroke="#2E2E3A" strokeWidth="1.2" />
    )}
  </g>
);

const LOGO_SIDE = ['#184410', '#246317', '#32851E', '#41AA27', '#53CE33', '#68EF3F'];
const LOGO_SCALE = 1.42;

const CoreLogo = ({
  x,
  y,
  prefix,
}: {
  x: number;
  y: number;
  prefix: string;
}) => {
  const plane = (lift: number) =>
    `translate(${x} ${y - lift}) matrix(${FACE_MATRIX.top} 0 0) scale(${LOGO_SCALE})`;
  const top = LOGO_SIDE.length;

  return (
    <g>
      <g
        transform={`${plane(0)} translate(2.4 2.4)`}
        opacity="0.32"
        filter={`url(#${prefix}-blur-sm)`}
      >
        <QrFinderSquares fill="#000000" />
      </g>
      {LOGO_SIDE.map((fill, k) => (
        <g key={fill} transform={plane(k)}>
          <QrFinderSquares fill={fill} />
        </g>
      ))}
      <g transform={plane(top)}>
        <QrFinderSquares fill="#68EF3F" />
        <QrFinderSquares fill="none" stroke="#F7FFB8" />
      </g>
    </g>
  );
};

const CoreDefs = ({ prefix }: { prefix: string }) => (
  <defs>
    <filter id={`${prefix}-blur-sm`} x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="3.5" />
    </filter>
    <filter id={`${prefix}-blur-glow`} x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="9" />
    </filter>
    <filter id={`${prefix}-blur-spill`} x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
  </defs>
);

const FolioCoreObject = (props: SVGProps<SVGSVGElement>) => {
  const uid = useId().replace(/[^\w-]/g, '');
  const prefix = `fqr-rest-${uid}`;
  const seam: SlabType = {
    half: MID.half - 2,
    radius: MID.radius - 2,
    top: MID.top + MID.depth - 1,
    depth: SEAM_GAP + 1,
  };
  const spillDy = BASE.top - MID.top;
  const [logoX, logoY] = [CX, CAP.top];

  return (
    <svg viewBox="0 0 1000 1000" role="img" aria-label="The FolioQR dynamic resolver core" {...props}>
      <CoreDefs prefix={prefix} />

      <SlabBody slab={BASE} />
      <SlabTop slab={BASE} groove={10} />
      <PanelLine slab={BASE} side="left" v={0.3} />
      <PanelLine slab={BASE} side="right" v={0.3} />
      <FaceMark slab={BASE} side="right" u={0.5} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={BASE} side="right" u={0.58} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={BASE} side="right" u={0.66} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={BASE} side="left" u={0.32} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={BASE} side="left" u={0.4} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />

      <g className="folio-seam-pulse">
        <path d={topPath(MID, 4, CX, spillDy)} fill={COBALT_BRIGHT} opacity="0.2" filter={`url(#${prefix}-blur-spill)`} />
        <path d={bodyPath(seam)} fill={COBALT_BRIGHT} opacity="0.65" filter={`url(#${prefix}-blur-glow)`} />
      </g>
      <path d={bodyPath(seam)} fill={COBALT} />

      <SlabBody slab={MID} />
      <SlabTop slab={MID} groove={11} />
      <PanelLine slab={MID} side="left" v={0.78} />
      <PanelLine slab={MID} side="right" v={0.78} />
      <FaceMark slab={MID} side="left" u={0.62} v={0.42} w={34} h={7.5} fill="#525263" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={MID} side="left" u={0.34} v={0.42} w={5} h={5} fill="#525263" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={MID} side="left" u={0.42} v={0.42} w={5} h={5} fill="#525263" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={MID} side="right" u={0.44} v={0.42} w={5} h={5} fill="#525263" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={MID} side="right" u={0.52} v={0.42} w={5} h={5} fill="#525263" blurSmId={`${prefix}-blur-sm`} />
      <FaceMark slab={MID} side="right" u={0.68} v={0.42} w={22} h={4.5} fill="#525263" blurSmId={`${prefix}-blur-sm`} />
      <g className="folio-seam-pulse">
        <FaceMark slab={MID} side="left" u={0.2} v={0.42} w={7} h={2.6} fill={COBALT_BRIGHT} glow blurSmId={`${prefix}-blur-sm`} />
      </g>

      <Fastener slab={MID} x={0} y={-MID.half + 28} />
      <Fastener slab={MID} x={-MID.half + 28} y={0} />
      <Fastener slab={MID} x={MID.half - 28} y={0} />
      <Fastener slab={MID} x={0} y={MID.half - 28} />

      <SlabBody slab={CAP} />
      <SlabTop slab={CAP} />
      <path d={topPath(CAP, 19)} fill="#15151C" stroke="#2F2F3D" strokeWidth="1.2" />
      <path d={topPath(CAP, 20.5)} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" opacity="0.9" />

      <CoreLogo x={logoX} y={logoY} prefix={prefix} />
    </svg>
  );
};

const FolioCoreShadow = (props: SVGProps<SVGSVGElement>) => {
  const uid = useId().replace(/[^\w-]/g, '');
  const floor = { ...BASE, top: BASE.top + BASE.depth + 30 };

  return (
    <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
      <defs>
        <filter id={`${uid}-blur-lg`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="26" />
        </filter>
        <filter id={`${uid}-blur-md`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      <path d={topPath(floor, -14)} fill="#68EF3F" opacity="0.08" filter={`url(#${uid}-blur-lg)`} />
      <path d={topPath(floor, 6)} fill="#000000" opacity="0.72" filter={`url(#${uid}-blur-md)`} />
    </svg>
  );
};

const BACKDROP_NODES: [number, number][] = [
  [118, 132],
  [318, 82],
  [690, 96],
  [884, 188],
  [936, 470],
  [70, 512],
  [150, 858],
  [850, 846],
];

const FolioDepthBackdrop = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
    <g fill="#0D0D12" fillOpacity="0.82" stroke="rgba(255,255,255,0.12)" strokeWidth="1" opacity="0.8">
      <rect width="290" height="250" rx="22" transform="matrix(0.866 -0.5 0 1 232 300)" />
      <rect width="290" height="250" rx="22" transform="matrix(0.866 0.5 0 1 520 150)" />
    </g>
    <g fill="#1A1A22" stroke="rgba(255,255,255,0.28)" strokeWidth="1">
      {BACKDROP_NODES.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 4 : 3} opacity="0.9" />
      ))}
    </g>
  </svg>
);

const SCATTER_DOTS = Array.from({ length: 26 }, (_, i) => {
  const a = (i * 137.5 * Math.PI) / 180;
  const r = 160 + ((i * 53) % 340);
  return [
    round(CX + r * Math.cos(a) * 1.02),
    round(CY + r * Math.sin(a) * RING_FLATTEN * 1.6),
    0.8 + (i % 3) * 0.5,
  ] as const;
});

const FolioTechnicalBackdrop = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
    <rect x={CX - 0.5} y="110" width="1" height="780" fill="rgba(255,255,255,0.16)" opacity="0.6" />
    <rect x="70" y={CY - 0.5} width="860" height="1" fill="rgba(255,255,255,0.18)" opacity="0.65" />

    <g fill="rgba(255,255,255,0.35)">
      {SCATTER_DOTS.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} opacity={0.3 + (i % 4) * 0.14} />
      ))}
    </g>

    <g stroke="rgba(255,255,255,0.28)" strokeWidth="1" opacity="0.65">
      {(
        [
          [212, 292],
          [790, 690],
          [860, 430],
          [150, 560],
        ] as const
      ).map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x - 5} ${y}h10M${x} ${y - 5}v10`} />
      ))}
    </g>
  </svg>
);

// ───── Orbital Rings & Neon Green Crystal Beads ─────
const FolioOrbitalSystem = (props: SVGProps<SVGSVGElement>) => (
  <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
    <g fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="1">
      <ellipse cx={CX} cy={CY} rx={RING_RX[0]} ry={RING_RX[0] * RING_FLATTEN} opacity="0.9" />
      <ellipse cx={CX} cy={CY} rx={RING_RX[1]} ry={RING_RX[1] * RING_FLATTEN} opacity="0.7" />
    </g>
  </svg>
);

type OrbitNode = { ring: 0 | 1; angle: number; size: number };

const ORBIT_NODES: OrbitNode[] = [
  { ring: 0, angle: 20, size: 7 },
  { ring: 0, angle: 110, size: 5.5 },
  { ring: 0, angle: 200, size: 8 },
  { ring: 0, angle: 290, size: 6 },
  { ring: 1, angle: 60, size: 6 },
  { ring: 1, angle: 132, size: 8 },
  { ring: 1, angle: 204, size: 5.5 },
  { ring: 1, angle: 276, size: 7 },
  { ring: 1, angle: 348, size: 6.5 },
];

const HERO_MOTION = {
  floatDistance: 10,
  floatSeconds: 6.5,
  tiltDegrees: 3.5,
  ringParallax: 12,
  backdropParallax: 5,
  orbitSeconds: [70, 95] as const,
  orbitOpenOpacity: 0.15,
};

const CrystalBead = ({ size, prefix }: { size: number; prefix: string }) => (
  <g filter={`url(#${prefix}-crystal-shadow)`}>
    <circle r={size * 1.45} fill="#68EF3F" opacity="0.22" />
    <circle r={size} fill="#68EF3F" />
    <circle cx={size * 0.2} cy={size * 0.24} r={size * 0.45} fill="#A6B800" opacity="0.7" />
    <circle r={size - 0.5} fill="none" stroke="#F7FFB8" strokeWidth="1" />
    <ellipse
      cx={-size * 0.32}
      cy={-size * 0.4}
      rx={size * 0.36}
      ry={size * 0.2}
      transform={`rotate(-30 ${-size * 0.32} ${-size * 0.4})`}
      fill="#FFFFFF"
      opacity="0.95"
    />
    <circle cx={size * 0.34} cy={-size * 0.5} r={Math.max(0.7, size * 0.07)} fill="#FFFFFF" opacity="0.85" />
  </g>
);

const FolioParticles = ({
  half,
  animate: shouldAnimate,
  paused = false,
  ...props
}: SVGProps<SVGSVGElement> & { half: 'back' | 'front'; animate: boolean; paused?: boolean }) => {
  const ref = useRef<SVGSVGElement>(null);
  const uid = useId().replace(/[^\w-]/g, '');
  const prefix = `fqr-${half}-${uid}`;
  const clipId = `${prefix}-clip`;

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    if (paused) svg.pauseAnimations();
    else svg.unpauseAnimations();
  }, [paused]);

  return (
    <svg ref={ref} viewBox="0 0 1000 1000" aria-hidden {...props}>
      <defs>
        <clipPath id={clipId}>
          {half === 'back' ? (
            <rect x="-200" y="-200" width="1400" height={CY + 200} />
          ) : (
            <rect x="-200" y={CY} width="1400" height="700" />
          )}
        </clipPath>
        <filter id={`${prefix}-crystal-shadow`} x="-80%" y="-80%" width="260%" height="260%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2.5" floodColor="#68EF3F" floodOpacity="0.28" />
        </filter>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {ORBIT_NODES.map((node, i) => {
          const rx = RING_RX[node.ring];
          const [x, y] = ringPoint(rx, node.angle);
          const dur = HERO_MOTION.orbitSeconds[node.ring];
          const reverse = node.ring === 1;
          const start = node.angle / 360;
          const begin = -dur * (reverse ? 1 - start : start);

          return (
            <g key={i} transform={shouldAnimate ? undefined : `translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
              <CrystalBead size={node.size} prefix={prefix} />
              {shouldAnimate && (
                <animateMotion
                  dur={`${dur}s`}
                  begin={`${begin}s`}
                  repeatCount="indefinite"
                  path={ringPath(rx)}
                  {...(reverse && { keyPoints: '1;0', keyTimes: '0;1', calcMode: 'linear' })}
                />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
};

// ───── Product Architecture Stages (5 Exploded Plates) ─────
const EASE = [0.22, 1, 0.36, 1] as const;

interface FolioStage {
  title: string;
  items: readonly string[];
  chips: readonly { label: string; Icon: LucideIcon }[];
  icon?: LucideIcon;
  side: 'left' | 'right';
  main?: boolean;
}

const STAGES: readonly FolioStage[] = [
  {
    title: 'Three QR Categories',
    items: ['Google Review', 'Social', 'Custom URL'],
    chips: [
      { label: 'Google Review', Icon: Star },
      { label: 'Social Profile', Icon: Share2 },
      { label: 'Custom HTTPS', Icon: Link2 },
    ],
    icon: QrCode,
    side: 'right',
  },
  {
    title: 'Hashed Activation',
    items: ['Scrypt Secrets', 'First-Save Lock'],
    chips: [
      { label: 'Activation Code', Icon: KeyRound },
      { label: 'Ownership Lock', Icon: Lock },
      { label: 'Account Claim', Icon: UserCheck },
    ],
    icon: KeyRound,
    side: 'left',
  },
  {
    title: 'Permanent /q/[code]',
    items: ['HTTP 307 Redirect', 'Zero Cache', 'Live DB'],
    chips: [
      { label: 'Shared Resolver', Icon: QrCode },
      { label: 'Server Validated', Icon: ShieldCheck },
      { label: 'Instant Redirect', Icon: Zap },
    ],
    side: 'right',
    main: true,
  },
  {
    title: 'Admin Governance',
    items: ['Change Requests', 'Immutable Audit'],
    chips: [
      { label: 'Request Queue', Icon: Inbox },
      { label: 'Audit History', Icon: History },
      { label: 'Kill Switch', Icon: ShieldAlert },
    ],
    icon: FileCheck2,
    side: 'left',
  },
  {
    title: 'Millimeter Print',
    items: ['Bleed Marks', 'A4 Sheets', 'ZIP Export'],
    chips: [
      { label: 'Print Templates', Icon: Printer },
      { label: 'Batch Studio', Icon: Layers },
      { label: 'PDF & SVG', Icon: FileDown },
    ],
    icon: Printer,
    side: 'right',
  },
];

const isMainStage = (stage: FolioStage) => Boolean(stage.main);

const EXPLODE = {
  spring: { stiffness: 105, damping: 25, mass: 1 },
  gap: 94,
  resolverLift: 12,
  topPlateY: 230,
  stagger: 0.05,
  scales: [0.63, 0.62, 0.7, 1.07, 1.06],
};

const STAGE_CARDS = {
  left: { edge: -2, width: 31 },
  right: { edge: 0, width: 29 },
  restInset: 10,
  outward: 2,
  beadSeconds: 1.6,
};

const PLATE_SLABS: SlabType[] = [
  { ...BASE, top: BASE.top + 17, depth: 17 },
  { ...BASE, top: BASE.top, depth: 17 },
  MID,
  { ...CAP, top: CAP.top + 7, depth: 7 },
  { ...CAP, top: CAP.top, depth: 7 },
];

const RESOLVER_PLATE = 2;

const TARGET_TOPS = PLATE_SLABS.map(
  (_, i) =>
    EXPLODE.topPlateY +
    (PLATE_SLABS.length - 1 - i) * EXPLODE.gap -
    (i === RESOLVER_PLATE ? EXPLODE.resolverLift : 0),
);

const TRAVEL = PLATE_SLABS.map((slab, i) => TARGET_TOPS[i] - slab.top);

const clamp = (v: number) => Math.min(1, Math.max(0, v));

const plateProgress = (i: number, p: number) => {
  const delay = Math.abs(i - RESOLVER_PLATE) * EXPLODE.stagger;
  return clamp((p - delay) / (1 - delay));
};

const plateY = (i: number, p: number) => TRAVEL[i] * plateProgress(i, p);
const plateScale = (i: number, p: number) => 1 + (EXPLODE.scales[i] - 1) * plateProgress(i, p);

const tipOffset = (i: number) => {
  const { half, radius } = PLATE_SLABS[i];
  return 0.866 * (2 * half - 0.586 * radius) * EXPLODE.scales[i];
};

const tipX = (i: number, side: 'left' | 'right') =>
  CX + (side === 'right' ? 1 : -1) * tipOffset(i);

const cornerY = (i: number) => TARGET_TOPS[i] + PLATE_SLABS[i].depth / 2;

const SKIRT = [0, 4, 0, 10, 10];

const Plate = ({
  index,
  progress,
  blurSpillId,
  children,
}: {
  index: number;
  progress: MotionValue<number>;
  blurSpillId: string;
  children: ReactNode;
}) => {
  const y = useTransform(progress, (v) => plateY(index, v));
  const scale = useTransform(progress, (v) => plateScale(index, v));
  const apart = useTransform(progress, (v) => plateProgress(index, v));
  const shadow = useTransform(apart, (v) => v * 0.16);

  const slab = PLATE_SLABS[index];
  const skirt = SKIRT[index];

  return (
    <m.g style={{ y, scale }}>
      {index > 0 && (
        <m.path
          d={topPath(slab, -6, CX, slab.depth + 34)}
          fill="#334155"
          filter={`url(#${blurSpillId})`}
          style={{ opacity: shadow }}
        />
      )}
      {skirt > 0 && (
        <m.g style={{ opacity: apart }}>
          <SlabBody
            slab={{ ...slab, top: slab.top + slab.depth - 1, depth: skirt + 1 }}
          />
        </m.g>
      )}
      {children}
    </m.g>
  );
};

const PlateNumber = ({
  slab,
  n,
  main = false,
}: {
  slab: SlabType;
  n: number;
  main?: boolean;
}) => {
  const k = slab.half * 0.56;
  const [x, y] = project(k, k, CX, slab.top);
  const plane = `matrix(${FACE_MATRIX.top} 0 0) rotate(-45)`;
  const label = String(n).padStart(2, '0');

  const textProps = {
    textAnchor: 'middle' as const,
    dominantBaseline: 'central' as const,
    fontSize: 25,
    fontWeight: 600,
    letterSpacing: 2.5,
  };

  return (
    <g transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`} aria-hidden>
      <text {...textProps} transform={`translate(0 0.9) ${plane}`} fill="#000000" opacity="0.75">
        {label}
      </text>
      <text {...textProps} transform={plane} fill={main ? '#68EF3F' : 'rgba(255,255,255,0.48)'}>
        {label}
      </text>
    </g>
  );
};

const ResolverEmphasis = ({
  progress,
  blurSpillId,
}: {
  progress: MotionValue<number>;
  blurSpillId: string;
}) => {
  const on = useTransform(progress, (v) => clamp((v - 0.5) / 0.4));
  const rim = useTransform(on, (v) => v * 0.92);
  const halo = useTransform(on, (v) => v * 0.6);
  const spill = useTransform(halo, (v) => v * 0.32);

  return (
    <g transform={`translate(${CX} ${MID.top}) matrix(${FACE_MATRIX.top} 0 0)`}>
      <m.circle r="86" fill={COBALT_BRIGHT} filter={`url(#${blurSpillId})`} style={{ opacity: spill }} />
      <m.circle r="56" fill="none" stroke={COBALT} strokeWidth="1.5" style={{ opacity: rim }} />
      <m.circle r="38" fill="none" stroke={COBALT_BRIGHT} strokeWidth="1" strokeDasharray="3 6" style={{ opacity: halo }} />
      <m.circle r="9" fill={COBALT_BRIGHT} style={{ opacity: rim }} />
    </g>
  );
};

const FolioExplodedCore = ({
  progress,
  ...props
}: SVGProps<SVGSVGElement> & { progress: MotionValue<number> }) => {
  const uid = useId().replace(/[^\w-]/g, '');
  const prefix = `fqr-exp-${uid}`;
  const strongGlow = useTransform(progress, (v) => clamp((v - 0.4) / 0.5) * 0.58);
  const seam = {
    half: MID.half - 2,
    radius: MID.radius - 2,
    top: MID.top + MID.depth - 1,
    depth: SEAM_GAP + 1,
  };

  const inlay = (slab: SlabType) => (
    <>
      <path d={topPath(slab, 19)} fill="#15151C" stroke="#2F2F3D" strokeWidth="1.2" />
      <path d={topPath(slab, 20.5)} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" opacity="0.9" />
    </>
  );

  return (
    <svg viewBox="0 0 1000 1000" aria-hidden {...props}>
      <CoreDefs prefix={prefix} />

      <Plate index={0} progress={progress} blurSpillId={`${prefix}-blur-spill`}>
        <SlabBody slab={PLATE_SLABS[0]} />
        <SlabTop slab={PLATE_SLABS[0]} groove={10} />
        <PlateNumber slab={PLATE_SLABS[0]} n={1} />
        <FaceMark slab={BASE} side="right" u={0.5} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={BASE} side="right" u={0.58} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={BASE} side="right" u={0.66} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={BASE} side="left" u={0.32} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={BASE} side="left" u={0.4} v={0.62} w={4.5} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
      </Plate>

      <Plate index={1} progress={progress} blurSpillId={`${prefix}-blur-spill`}>
        <SlabBody slab={PLATE_SLABS[1]} />
        <SlabTop slab={PLATE_SLABS[1]} groove={10} />
        <PlateNumber slab={PLATE_SLABS[1]} n={2} />
        <PanelLine slab={BASE} side="left" v={0.3} />
        <PanelLine slab={BASE} side="right" v={0.3} />
      </Plate>

      <Plate index={RESOLVER_PLATE} progress={progress} blurSpillId={`${prefix}-blur-spill`}>
        <g className="folio-seam-pulse">
          <path d={topPath(MID, 4, CX, BASE.top - MID.top)} fill={COBALT_BRIGHT} opacity="0.22" filter={`url(#${prefix}-blur-spill)`} />
          <path d={bodyPath(seam)} fill={COBALT_BRIGHT} opacity="0.58" filter={`url(#${prefix}-blur-glow)`} />
        </g>
        <m.path d={bodyPath(seam)} fill={COBALT_BRIGHT} filter={`url(#${prefix}-blur-glow)`} style={{ opacity: strongGlow }} />
        <path d={bodyPath(seam)} fill={COBALT} />
        <SlabBody slab={MID} />
        <SlabTop slab={MID} groove={11} />
        <PlateNumber slab={MID} n={3} main />
        <PanelLine slab={MID} side="left" v={0.78} />
        <PanelLine slab={MID} side="right" v={0.78} />
        <FaceMark slab={MID} side="left" u={0.62} v={0.42} w={34} h={7.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={MID} side="left" u={0.34} v={0.42} w={5} h={5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={MID} side="left" u={0.42} v={0.42} w={5} h={5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={MID} side="right" u={0.44} v={0.42} w={5} h={5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={MID} side="right" u={0.52} v={0.42} w={5} h={5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <FaceMark slab={MID} side="right" u={0.68} v={0.42} w={22} h={4.5} fill="#64748B" blurSmId={`${prefix}-blur-sm`} />
        <g className="folio-seam-pulse">
          <FaceMark slab={MID} side="left" u={0.2} v={0.42} w={7} h={2.6} fill={COBALT_BRIGHT} glow blurSmId={`${prefix}-blur-sm`} />
        </g>
        <Fastener slab={MID} x={0} y={-MID.half + 28} />
        <Fastener slab={MID} x={-MID.half + 28} y={0} />
        <Fastener slab={MID} x={MID.half - 28} y={0} />
        <Fastener slab={MID} x={0} y={MID.half - 28} />
        <ResolverEmphasis progress={progress} blurSpillId={`${prefix}-blur-spill`} />
      </Plate>

      <Plate index={3} progress={progress} blurSpillId={`${prefix}-blur-spill`}>
        <SlabBody slab={PLATE_SLABS[3]} />
        <SlabTop slab={PLATE_SLABS[3]} />
        {inlay(PLATE_SLABS[3])}
        <PlateNumber slab={PLATE_SLABS[3]} n={4} />
      </Plate>

      <Plate index={4} progress={progress} blurSpillId={`${prefix}-blur-spill`}>
        <SlabBody slab={PLATE_SLABS[4]} />
        <SlabTop slab={PLATE_SLABS[4]} />
        {inlay(CAP)}
        <CoreLogo x={CX} y={CAP.top} prefix={prefix} />
      </Plate>
    </svg>
  );
};

// ───── Stage Cards & Connectors ─────
const StageChips = ({
  stage,
  tiles,
  className,
}: {
  stage: FolioStage;
  tiles: boolean;
  className?: string;
}) => (
  <div
    className={cn(
      'folio-stage-apps flex shrink-0 items-center',
      tiles ? 'gap-[0.42em]' : 'gap-[0.28em]',
      className,
    )}
  >
    {stage.chips.map(({ label, Icon }) =>
      tiles ? (
        <span
          key={label}
          title={label}
          className="grid size-[2.1em] place-items-center rounded-[0.55em] border border-white/[0.14] bg-white/[0.08] text-[#68EF3F]"
        >
          <Icon className="size-[1.08em]" strokeWidth={1.9} aria-hidden />
        </span>
      ) : (
        <span
          key={label}
          title={label}
          className="grid size-[1.7em] place-items-center rounded-[0.45em] bg-white/[0.08] text-white/75"
        >
          <Icon className="size-[0.95em]" strokeWidth={1.8} aria-hidden />
        </span>
      ),
    )}
    <span className="sr-only">{stage.chips.map((c) => c.label).join(', ')}</span>
  </div>
);

const StageCardBody = ({ index }: { index: number }) => {
  const stage = STAGES[index];
  const main = isMainStage(stage);
  const StageIcon = stage.icon ?? null;

  return (
    <div className="grid grid-cols-[1.35em_minmax(0,1fr)_auto] items-start gap-x-[0.5em]">
      <span className="col-start-1 row-start-1 flex h-[1.64em] items-center font-mono text-[0.8em] font-medium text-white/45 tabular-nums">
        {String(index + 1).padStart(2, '0')}
      </span>
      <div
        className={cn(
          'col-start-2 row-start-1 flex flex-wrap items-baseline justify-between gap-x-[0.6em]',
          main && 'col-span-2',
        )}
      >
        <p className="text-[1.05em] leading-[1.25] font-semibold tracking-[-0.015em] text-white md:whitespace-nowrap">
          {stage.title}
        </p>
        {main && (
          <span className="shrink-0 text-[0.72em] font-semibold tracking-[0.11em] text-[#68EF3F] uppercase">
            Core Engine
          </span>
        )}
      </div>

      {StageIcon && (
        <span className="col-start-1 row-start-2 mt-[0.4em] flex h-[1.276em] items-center">
          <StageIcon className="size-[1.18em] text-[#68EF3F]" strokeWidth={1.75} aria-hidden />
        </span>
      )}
      <div className={cn('col-start-2 row-start-2 mt-[0.4em]', main && 'col-span-2')}>
        <p className="text-[0.88em] leading-[1.45] text-white/60">{stage.items.join(' · ')}</p>
        {main && <StageChips stage={stage} tiles className="mt-[0.7em] justify-end" />}
      </div>

      {!main && (
        <StageChips stage={stage} tiles={false} className="col-start-3 row-span-2 row-start-1 self-center" />
      )}
    </div>
  );
};

const pct = (n: number) => `${(n / ARTBOARD) * 100}%`;
const cardDirection = (index: number) => (STAGES[index].side === 'left' ? -1 : 1);

const StageCard = ({
  index,
  progress,
  open,
  lit,
  onHover,
}: {
  index: number;
  progress: MotionValue<number>;
  open: boolean;
  lit: boolean;
  onHover: (index: number | null) => void;
}) => {
  const opacity = useTransform(progress, [0.35, 0.9], [0, 1]);
  const x = useTransform(
    progress,
    [0, 1],
    [-cardDirection(index) * STAGE_CARDS.restInset, cardDirection(index) * STAGE_CARDS.outward],
  );

  const stage = STAGES[index];
  const { edge, width } = STAGE_CARDS[stage.side];
  const left = stage.side === 'left' ? edge : 100 - edge - width;

  const handlePointerEnter = (e: ReactPointerEvent) => {
    if (e.pointerType === 'mouse') onHover(index);
  };
  const handlePointerLeave = () => onHover(null);

  return (
    <li
      style={{ top: pct(cornerY(index)), left: `${left}%`, width: `${width}%` }}
      className="absolute -translate-y-1/2"
    >
      <m.div
        style={{ opacity, x }}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        className={cn(
          'folio-stage-card px-[0.9em] py-[0.85em]',
          open && 'pointer-events-auto',
          lit && 'folio-stage-card-lit',
        )}
      >
        <StageCardBody index={index} />
      </m.div>
    </li>
  );
};

const StageCards = ({
  progress,
  open,
  hovered,
  onHover,
}: {
  progress: MotionValue<number>;
  open: boolean;
  hovered: number | null;
  onHover: (index: number | null) => void;
}) => (
  <ul
    aria-label="FolioQR architecture layers"
    aria-hidden={!open}
    className="pointer-events-none absolute inset-0 m-0 hidden list-none p-0 text-[clamp(10px,1.65cqw,14.5px)] md:block"
  >
    {STAGES.map((stage, i) => (
      <StageCard
        key={stage.title}
        index={i}
        progress={progress}
        open={open}
        lit={hovered === i}
        onHover={onHover}
      />
    ))}
  </ul>
);

const lineEnds = (plate: number, card: number, side: 'left' | 'right') => {
  const dir = side === 'right' ? 1 : -1;
  return { plateX: plate + dir * 7, nodeX: card - dir * 10 };
};

const StageConnector = ({
  plate,
  card,
  y,
  side,
  index,
  main,
  lit,
  active,
  progress,
  className,
}: {
  className?: string;
  plate: number;
  card: number;
  y: number;
  side: 'left' | 'right';
  index: number;
  main: boolean;
  lit: boolean;
  active: boolean;
  progress: MotionValue<number>;
}) => {
  const show = useTransform(progress, [0.55, 0.9], [0, 1]);
  const t = useMotionValue(0);
  const beadX = useTransform(t, (k) => {
    const ends = lineEnds(plate, card, side);
    return ends.nodeX + (ends.plateX - ends.nodeX) * k;
  });
  const beadOpacity = useTransform([t, show], (vals: number[]) => vals[1] * Math.sin(Math.PI * vals[0]));
  const { plateX, nodeX } = lineEnds(plate, card, side);

  useEffect(() => {
    if (!active) return;
    const controls = animate(t, [0, 1], {
      duration: STAGE_CARDS.beadSeconds,
      ease: 'easeInOut',
      repeat: Infinity,
      repeatDelay: 1.4,
      delay: 0.5 + index * 0.25,
    });
    return () => {
      controls.stop();
      t.set(0);
    };
  }, [active, index, t]);

  return (
    <m.svg aria-hidden viewBox={`0 0 ${ARTBOARD} ${ARTBOARD}`} style={{ opacity: show }} className={className}>
      <line x1={plateX} x2={nodeX} y1={y} y2={y} stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      <m.line
        x1={plateX}
        x2={nodeX}
        y1={y}
        y2={y}
        stroke={COBALT_BRIGHT}
        strokeWidth="1.25"
        initial={false}
        animate={{ opacity: lit ? 0.92 : 0 }}
        transition={{ duration: 0.25 }}
      />
      <circle cx={plateX} cy={y} r="2.6" fill="rgba(255,255,255,0.45)" />
      <m.circle
        cx={nodeX}
        cy={y}
        r={main ? 10 : 8}
        fill={COBALT_BRIGHT}
        initial={false}
        animate={{ opacity: lit || main ? 0.22 : 0.12 }}
        transition={{ duration: 0.25 }}
      />
      <circle cx={nodeX} cy={y} r="3.6" fill={COBALT_BRIGHT} />
      <m.circle cx={beadX} cy={y} r="2.6" fill={COBALT_BRIGHT} style={{ opacity: beadOpacity }} />
    </m.svg>
  );
};

const StageConnectors = ({
  progress,
  active,
  hovered,
}: {
  progress: MotionValue<number>;
  active: boolean;
  hovered: number | null;
}) => (
  <div className="pointer-events-none absolute inset-0 hidden md:block">
    {STAGES.map((stage, i) => {
      const { edge, width } = STAGE_CARDS[stage.side];
      const cardEdge = stage.side === 'left' ? (edge + width) * 10 : (100 - edge - width) * 10;

      return (
        <StageConnector
          key={stage.title}
          plate={tipX(i, stage.side)}
          card={cardEdge}
          y={cornerY(i)}
          side={stage.side}
          index={i}
          main={isMainStage(stage)}
          lit={hovered === i}
          active={active}
          progress={progress}
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        />
      );
    })}
  </div>
);

const StageList = ({ reduce }: { reduce: boolean }) => (
  <m.ul
    initial={reduce ? false : { opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.85, delay: 0.45, ease: EASE }}
    aria-label="FolioQR architecture layers"
    className="m-0 grid list-none grid-cols-1 gap-2.5 p-0 text-[13px] sm:grid-cols-2 md:hidden"
  >
    {STAGES.map((stage, i) => (
      <li key={stage.title} className="folio-stage-card px-[1.05em] py-[0.95em]">
        <StageCardBody index={i} />
      </li>
    ))}
  </m.ul>
);

// ───── Core Visual Stage ─────
const subscribeToVisibility = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};
const isPageVisible = () => !document.hidden;
const isPageVisibleOnServer = () => true;

const ParallaxLayer = ({
  x,
  y,
  reach,
  children,
}: {
  x: MotionValue<number>;
  y: MotionValue<number>;
  reach: number;
  children: ReactNode;
}) => {
  const tx = useTransform(x, (v) => v * reach);
  const ty = useTransform(y, (v) => v * reach);

  return (
    <m.div style={{ x: tx, y: ty }} className="pointer-events-none absolute inset-0">
      {children}
    </m.div>
  );
};

const Tilted = ({
  rotateX,
  rotateY,
  children,
}: {
  rotateX: MotionValue<number>;
  rotateY: MotionValue<number>;
  children: ReactNode;
}) => (
  <div className="pointer-events-none absolute inset-0 [perspective:1400px]">
    <m.div style={{ rotateX, rotateY }} className="absolute inset-0">
      <div className="folio-float absolute inset-0">{children}</div>
    </m.div>
  </div>
);

const CoreVisual = () => {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const pointerType = useRef('mouse');
  const visualRef = useRef<HTMLDivElement>(null);

  const reduce = useReducedMotion() ?? false;
  const onScreen = useInView(visualRef, { initial: true, margin: '40px' });
  const pageVisible = useSyncExternalStore(subscribeToVisibility, isPageVisible, isPageVisibleOnServer);

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const x = useSpring(px, { stiffness: 55, damping: 18, mass: 0.9 });
  const y = useSpring(py, { stiffness: 55, damping: 18, mass: 0.9 });
  const rotateY = useTransform(x, (v) => v * HERO_MOTION.tiltDegrees);

  const target = useMotionValue(0);
  const progress = useSpring(target, reduce ? { duration: 0.01 } : EXPLODE.spring);

  const rotateX = useTransform([y, progress], (vals: number[]) => vals[0] * -HERO_MOTION.tiltDegrees + vals[1] * 4);
  const restOpacity = useTransform(progress, [0, 0.04], [1, 0]);
  const explodedOpacity = useTransform(progress, [0, 0.03], [0, 1]);
  const shadowOpacity = useTransform(progress, [0, 1], [1, 0.55]);
  const orbitOpacity = useTransform(progress, [0, 0.6], [1, HERO_MOTION.orbitOpenOpacity]);
  const hintOpacity = useTransform(progress, [0, 0.25], [1, 0]);

  const beadsPaused = open || !onScreen || !pageVisible;

  useEffect(() => {
    target.set(open ? 1 : 0);
  }, [open, target]);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reduce || e.pointerType !== 'mouse') return;
    const box = e.currentTarget.getBoundingClientRect();
    px.set(((e.clientX - box.left) / box.width - 0.5) * 2);
    py.set(((e.clientY - box.top) / box.height - 0.5) * 2);
  };

  const handlePointerLeave = () => {
    px.set(0);
    py.set(0);
    setOpen(false);
  };

  const handleCardHover = (index: number | null) => {
    setHovered(index);
    if (index !== null && !reduce) setOpen(true);
  };

  const handleCorePointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    pointerType.current = e.pointerType;
  };

  const handleCorePointerEnter = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && !reduce) setOpen(true);
  };

  const handleCoreClick = (e: MouseEvent<HTMLButtonElement>) => {
    if (e.detail === 0 || pointerType.current !== 'mouse') setOpen((v) => !v);
  };

  const handleCoreBlur = () => {
    setOpen(false);
  };

  return (
    <LazyMotion features={domAnimation}>
      <>
        <div
          ref={visualRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          className="folio-enter @container relative -my-[6%] -ml-[12.5%] aspect-square w-[125%] max-w-none md:mx-auto md:my-0 md:w-full md:max-w-[820px] lg:mx-0 lg:w-[104%] lg:max-w-none"
        >
          <div className="absolute inset-0">
            <div aria-hidden className="folio-halo pointer-events-none absolute inset-[6%]" />

            <div className="folio-fade-edge absolute inset-0">
              <ParallaxLayer x={x} y={y} reach={-HERO_MOTION.backdropParallax}>
                <FolioDepthBackdrop className="absolute inset-0 size-full overflow-visible" />
                <FolioTechnicalBackdrop className="absolute inset-0 size-full overflow-visible" />
              </ParallaxLayer>
            </div>

            <ParallaxLayer x={x} y={y} reach={HERO_MOTION.ringParallax}>
              <m.div style={{ opacity: orbitOpacity }} className="absolute inset-0">
                <FolioOrbitalSystem className="absolute inset-0 size-full overflow-visible" />
                <FolioParticles
                  half="back"
                  animate={!reduce}
                  paused={beadsPaused}
                  className="absolute inset-0 size-full overflow-visible"
                />
              </m.div>
            </ParallaxLayer>

            <m.div style={{ opacity: shadowOpacity }} className="absolute inset-0">
              <FolioCoreShadow className="pointer-events-none absolute inset-0 size-full overflow-visible" />
            </m.div>

            <Tilted rotateX={rotateX} rotateY={rotateY}>
              <m.div style={{ opacity: restOpacity }} className="absolute inset-0">
                <FolioCoreObject className="absolute inset-0 size-full overflow-visible" />
              </m.div>
              <m.div style={{ opacity: explodedOpacity }} className="absolute inset-0">
                <FolioExplodedCore progress={progress} className="absolute inset-0 size-full overflow-visible" />
              </m.div>
              <StageConnectors progress={progress} active={open && !reduce} hovered={hovered} />
            </Tilted>

            <ParallaxLayer x={x} y={y} reach={HERO_MOTION.ringParallax}>
              <m.div style={{ opacity: orbitOpacity }} className="absolute inset-0">
                <FolioParticles
                  half="front"
                  animate={!reduce}
                  paused={beadsPaused}
                  className="absolute inset-0 size-full overflow-visible"
                />
              </m.div>
            </ParallaxLayer>

            <Tilted rotateX={rotateX} rotateY={rotateY}>
              <StageCards progress={progress} open={open} hovered={hovered} onHover={handleCardHover} />
            </Tilted>
          </div>

          <m.p
            aria-hidden
            style={{ opacity: hintOpacity }}
            className="pointer-events-none absolute top-[84%] left-1/2 m-0 flex -translate-x-1/2 items-center gap-1.5 text-[12.5px] whitespace-nowrap text-white/55"
          >
            <MousePointer2 className="size-3.5 text-[#68EF3F]" strokeWidth={1.8} />
            <span className="[@media(hover:none)]:hidden">Hover core to inspect layers</span>
            <span className="hidden [@media(hover:none)]:inline">Tap core to inspect layers</span>
          </m.p>

          <button
            type="button"
            aria-expanded={open}
            aria-label="Inspect FolioQR 5-layer architecture"
            onPointerDown={handleCorePointerDown}
            onPointerEnter={handleCorePointerEnter}
            onClick={handleCoreClick}
            onBlur={handleCoreBlur}
            className="absolute top-[30%] left-[22%] h-[44%] w-[56%] cursor-default rounded-[3rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#68EF3F]"
          />
        </div>
        <StageList reduce={reduce} />
      </>
    </LazyMotion>
  );
};

// ───── 3D Cube Flip Button Label ─────
const FlipLabel = ({ children, className }: { children: ReactNode; className?: string }) => (
  <span className="folio-flip-box">
    <span className={cn('folio-flip-face', className)}>{children}</span>
    <span aria-hidden className={cn('folio-flip-face folio-flip-back', className)}>
      {children}
    </span>
  </span>
);

// ───── Isometric Floor Spotlight Grid ─────
const FLOOR_CELL = { w: 84, h: 48 };
const SPOTLIGHT_DIAMETER = 340;

const FolioFloorGrid = ({
  id,
  stroke = 'rgba(255,255,255,0.16)',
  strokeWidth = 0.8,
  ...props
}: SVGProps<SVGSVGElement> & { id: string; stroke?: string; strokeWidth?: number }) => (
  <svg aria-hidden width="100%" height="100%" {...props}>
    <defs>
      <pattern id={id} width={FLOOR_CELL.w} height={FLOOR_CELL.h} patternUnits="userSpaceOnUse">
        <path
          d={`M0 ${FLOOR_CELL.h / 2}L${FLOOR_CELL.w / 2} 0L${FLOOR_CELL.w} ${FLOOR_CELL.h / 2}M0 ${FLOOR_CELL.h / 2}L${FLOOR_CELL.w / 2} ${FLOOR_CELL.h}L${FLOOR_CELL.w} ${FLOOR_CELL.h / 2}`}
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${id})`} />
  </svg>
);

const HeroFloor = () => {
  const ref = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const litRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    const spot = spotRef.current;
    const lit = litRef.current;
    const section = el?.parentElement;

    if (!el || !spot || !lit || !section) return;

    const resize = new ResizeObserver(([entry]) => {
      lit.style.width = `${entry.contentRect.width}px`;
      lit.style.height = `${entry.contentRect.height}px`;
    });
    resize.observe(section);

    let frame = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = section.getBoundingClientRect();
        const x = e.clientX - box.left - SPOTLIGHT_DIAMETER / 2;
        const y = e.clientY - box.top - SPOTLIGHT_DIAMETER / 2;
        spot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        lit.style.transform = `translate3d(${-x}px, ${-y}px, 0)`;
        el.dataset.spot = 'on';
      });
    };

    const handlePointerLeave = () => {
      cancelAnimationFrame(frame);
      el.dataset.spot = 'off';
    };

    section.addEventListener('pointermove', handlePointerMove);
    section.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      section.removeEventListener('pointermove', handlePointerMove);
      section.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden data-spot="off" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <FolioFloorGrid id="fqr-floor-cell" className="folio-floor absolute inset-0" />
      <div
        ref={spotRef}
        style={{ width: SPOTLIGHT_DIAMETER, height: SPOTLIGHT_DIAMETER }}
        className="folio-floor-spot"
      >
        <div ref={litRef} className="folio-floor-lit">
          <FolioFloorGrid id="fqr-floor-cell-lit" stroke={COBALT_BRIGHT} strokeWidth={1} className="block size-full" />
        </div>
      </div>
    </div>
  );
};

// ───── FolioQR Architectural Notch Navbar ─────
const LEFT_NAV_ITEMS = [
  { label: 'Categories', href: '#categories', Icon: Layers },
  { label: 'How It Works', href: '#lifecycle', Icon: Zap },
] as const;

const RIGHT_NAV_ITEMS = [
  { label: 'Print Specs', href: '#print-standards', Icon: Printer },
  { label: 'Activate QR', href: '#claim-code', Icon: KeyRound },
] as const;

export interface FolioNavbarProps {
  isSignedIn: boolean;
  workspacePath: string;
}

const NotchNavLink = ({
  href,
  label,
  Icon,
}: {
  href: string;
  label: string;
  Icon: LucideIcon;
}) => (
  <a
    href={href}
    className="group inline-flex items-center gap-1.5 py-1.5 text-[13px] font-medium text-white/65 transition-colors hover:text-[#68EF3F] focus-visible:text-[#68EF3F] focus-visible:outline-none whitespace-nowrap shrink-0"
  >
    <Icon
      className="size-3.5 text-white/40 transition-colors group-hover:text-[#68EF3F] shrink-0"
      strokeWidth={1.85}
      aria-hidden="true"
    />
    <span>{label}</span>
  </a>
);

export function FolioNavbar({ isSignedIn, workspacePath }: FolioNavbarProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion() ?? false;

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    const root = el?.closest<HTMLElement>('.folio-root');
    if (!el || !root) return;

    const measure = () =>
      root.style.setProperty('--fqr-nav-space', `${el.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(el);
    document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, []);

  const lineStroke = scrolled ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)';

  return (
    <>
      <header
        ref={wrapRef}
        className="fixed top-0 inset-x-0 z-50 h-16 flex px-0 pointer-events-none"
      >
        {/* Left Side Bar */}
        <div className="flex-1 h-10 bg-[#0B0B0C]/95 backdrop-blur-md z-20 relative min-w-0 pointer-events-auto">
          <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
            <line x1="0" y1="39.5" x2="100%" y2="39.5" stroke={lineStroke} strokeWidth={1} />
            <line x1="0" y1="36.5" x2="100%" y2="36.5" stroke="rgba(255,255,255,0.06)" strokeWidth={0.75} />
          </svg>
        </div>

        {/* Responsive 3-Slice Notch Container */}
        <div className="flex h-16 relative z-10 flex-1 md:flex-none shrink-0 -ml-px pointer-events-auto">
          {/* Left Notch Curve */}
          <div className="w-[42px] sm:w-[50px] h-full relative shrink-0">
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 50 64"
              preserveAspectRatio="none"
            >
              <path
                d="M0 0 H50 V64 C25 64 25 40 0 40 Z"
                fill="rgba(11,11,12,0.96)"
              />
              <path
                d="M0 39.5 C25 39.5 25 63.5 50 63.5"
                fill="none"
                stroke={lineStroke}
                strokeWidth={1}
              />
              <path
                d="M0 36.5 C25 36.5 25 60.5 50 60.5"
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={0.75}
              />
            </svg>
          </div>

          {/* Center Notch Content Bar */}
          <div className="flex-1 md:flex-none h-full relative min-w-0 -ml-px bg-[#0B0B0C]/95 backdrop-blur-md">
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              preserveAspectRatio="none"
            >
              <line x1="0" y1="63.5" x2="100%" y2="63.5" stroke={lineStroke} strokeWidth={1} />
              <line x1="0" y1="60.5" x2="100%" y2="60.5" stroke="rgba(255,255,255,0.06)" strokeWidth={0.75} />
            </svg>

            <div className="relative w-full h-full flex items-center justify-between gap-4 lg:gap-7 px-3 sm:px-6 lg:px-8 pb-0.5">
              {/* Desktop Left Nav */}
              <nav aria-label="Primary sections" className="hidden md:flex items-center gap-5 lg:gap-6 shrink-0">
                {LEFT_NAV_ITEMS.map((item) => (
                  <NotchNavLink key={item.label} {...item} />
                ))}
              </nav>

              {/* Mobile Menu Button (Left) */}
              <button
                type="button"
                className="md:hidden p-1.5 rounded-md text-white/75 hover:text-white hover:bg-white/[0.08] transition-colors"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileMenuOpen}
                aria-controls="folio-notch-mobile-menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>

              {/* Centered FolioQR Brand Lockup */}
              <div className="flex justify-center shrink-0 mx-1 lg:mx-2">
                <Link
                  to="/"
                  aria-label="FolioQR home"
                  className="group flex items-center gap-2 text-white whitespace-nowrap"
                >
                  <FolioQrMark className="size-6 shrink-0 transition-transform duration-200 group-hover:scale-105" />
                  <span className="font-display text-base font-bold tracking-tight">FolioQR</span>
                </Link>
              </div>

              {/* Desktop Right Nav + Action */}
              <nav aria-label="Secondary actions" className="hidden md:flex items-center gap-5 lg:gap-6 shrink-0">
                {RIGHT_NAV_ITEMS.map((item) => (
                  <NotchNavLink key={item.label} {...item} />
                ))}

                <div className="flex items-center gap-3 pl-4 border-l border-white/[0.12] shrink-0">
                  <Link
                    to={isSignedIn ? workspacePath : '/login'}
                    className="folio-flip inline-flex h-9 items-center rounded-xl bg-[#68EF3F] px-3.5 text-xs font-semibold text-[#0B0B0C] transition-colors hover:bg-[#56DC2E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#68EF3F] whitespace-nowrap shrink-0"
                  >
                    <FlipLabel className="gap-1.5">
                      {isSignedIn ? 'Open Workspace' : 'Sign In'}
                      <ArrowRight className="size-3.5" strokeWidth={2.2} aria-hidden />
                    </FlipLabel>
                  </Link>
                </div>
              </nav>

              {/* Mobile Right Action */}
              <div className="md:hidden flex items-center shrink-0">
                <Link
                  to={isSignedIn ? workspacePath : '/login'}
                  className="inline-flex h-8 items-center rounded-xl bg-[#68EF3F] px-3 text-xs font-semibold text-[#0B0B0C] hover:bg-[#56DC2E] transition-colors whitespace-nowrap"
                >
                  {isSignedIn ? 'Workspace' : 'Sign In'}
                </Link>
              </div>
            </div>
          </div>

          {/* Right Notch Curve */}
          <div className="w-[42px] sm:w-[50px] h-full relative shrink-0 -ml-px">
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              viewBox="0 0 50 64"
              preserveAspectRatio="none"
            >
              <path
                d="M0 0 H50 V40 C25 40 25 64 0 64 Z"
                fill="rgba(11,11,12,0.96)"
              />
              <path
                d="M0 63.5 C25 63.5 25 39.5 50 39.5"
                fill="none"
                stroke={lineStroke}
                strokeWidth={1}
              />
              <path
                d="M0 60.5 C25 60.5 25 36.5 50 36.5"
                fill="none"
                stroke="rgba(255,255,255,0.06)"
                strokeWidth={0.75}
              />
            </svg>
          </div>
        </div>

        {/* Right Side Bar */}
        <div className="flex-1 h-10 bg-[#0B0B0C]/95 backdrop-blur-md z-20 relative min-w-0 -ml-px pointer-events-auto">
          <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
            <line x1="0" y1="39.5" x2="100%" y2="39.5" stroke={lineStroke} strokeWidth={1} />
            <line x1="0" y1="36.5" x2="100%" y2="36.5" stroke="rgba(255,255,255,0.06)" strokeWidth={0.75} />
          </svg>
        </div>
      </header>

      {/* Mobile Dropdown Navigation */}
      <FramerAnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            id="folio-notch-mobile-menu"
            initial={reduce ? false : { opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -14 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-0 top-16 z-40 bg-[#0B0B0C] border-b border-white/[0.12] p-4 md:hidden shadow-2xl"
          >
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {[...LEFT_NAV_ITEMS, ...RIGHT_NAV_ITEMS].map((item) => {
                const Icon = item.Icon;
                return (
                  <a
                    key={item.label}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-white/75 hover:bg-white/[0.06] hover:text-[#68EF3F] transition-colors"
                  >
                    <Icon className="w-4 h-4 text-white/45" aria-hidden="true" />
                    <span>{item.label}</span>
                  </a>
                );
              })}
              <div className="h-px bg-white/[0.12] my-2" />
              <Link
                to={isSignedIn ? workspacePath : '/login'}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#68EF3F] text-[#0B0B0C] text-sm font-semibold hover:bg-[#56DC2E] transition-colors"
              >
                <span>{isSignedIn ? 'Open Workspace' : 'Sign In to Workspace'}</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </nav>
          </motion.div>
        )}
      </FramerAnimatePresence>
    </>
  );
}

export const NotchNavbar = FolioNavbar;

// ───── Hero Copy & Proof Strip ─────
const ARCHITECTURE_PILLARS = [
  { value: '3 Categories', label: 'Google · Social · URL', Icon: QrCode },
  { value: 'HTTP 307', label: 'Live Dynamic Routing', Icon: ShieldCheck },
  { value: '4-Module', label: 'ISO Quiet-Zone Print', Icon: Printer },
] as const;

const riseDelay = (delay: number) => ({ style: { animationDelay: `${delay}s` } });

const HeroCopy = ({
  isSignedIn,
  workspacePath,
}: {
  isSignedIn: boolean;
  workspacePath: string;
}) => (
  <div className="flex flex-col justify-center">
    <p
      {...riseDelay(0.08)}
      className="folio-rise text-xs font-medium tracking-[0.14em] text-white/50 uppercase"
    >
      Google Reviews · Social Media · Custom HTTPS Links
    </p>

    <h1
      id="folio-hero-title"
      {...riseDelay(0.16)}
      className="folio-rise folio-h1 mt-5 font-bold text-white"
    >
      <span className="block lg:whitespace-nowrap">Permanent dynamic</span>
      <span className="block lg:whitespace-nowrap">QR codes built for</span>
      <span className="block lg:whitespace-nowrap">
        commercial <span className="text-[#68EF3F]">print.</span>
      </span>
    </h1>

    <p
      {...riseDelay(0.28)}
      className="folio-rise mt-6 max-w-[33rem] text-[16px] leading-[1.6] text-white/65 lg:text-[17px]"
    >
      Every QR code encodes a permanent platform URL rather than the destination itself. Claim and lock targets once with a protected key, then update links anytime without reprinting.
    </p>

    <div {...riseDelay(0.38)} className="folio-rise mt-8 flex flex-wrap items-center gap-3">
      <Link
        to={isSignedIn ? workspacePath : '/login'}
        className="folio-flip inline-flex h-12 items-center rounded-xl bg-[#68EF3F] px-6 text-sm font-semibold text-[#0B0B0C] shadow-xs transition-colors hover:bg-[#56DC2E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#68EF3F] sm:h-13"
      >
        <FlipLabel className="gap-2.5">
          {isSignedIn ? 'Go to Dashboard' : 'Sign In to Workspace'}
          <ArrowRight className="size-4" strokeWidth={2.2} aria-hidden />
        </FlipLabel>
      </Link>
      <a
        href="#claim-code"
        className="folio-flip inline-flex h-12 items-center rounded-xl border border-white/[0.16] bg-white/[0.06] px-5 text-sm font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#68EF3F] sm:h-13"
      >
        <FlipLabel className="gap-2.5">
          <QrCode className="size-4 text-[#68EF3F]" strokeWidth={1.8} aria-hidden />
          Activate a Printed QR
        </FlipLabel>
      </a>
    </div>

    <dl {...riseDelay(0.5)} className="folio-rise mt-10 grid grid-cols-3 sm:flex sm:items-stretch lg:mt-14">
      {ARCHITECTURE_PILLARS.map(({ value, label, Icon }, i) => (
        <div
          key={label}
          className={cn(
            'flex flex-col items-start gap-2 pr-3 sm:flex-row sm:items-center sm:gap-3 sm:pr-7',
            i > 0 && 'border-l border-white/[0.14] pl-3 sm:pl-7',
          )}
        >
          <Icon className="size-7 shrink-0 text-[#68EF3F]" strokeWidth={1.5} aria-hidden />
          <div>
            <dd className="text-[13.5px] leading-5 font-semibold text-white tabular-nums">{value}</dd>
            <dt className="text-[12.5px] leading-5 text-white/55">{label}</dt>
          </div>
        </div>
      ))}
    </dl>
  </div>
);

const MOTION_VARS = {
  '--fqr-float': HERO_MOTION.floatDistance,
  '--fqr-float-seconds': `${HERO_MOTION.floatSeconds}s`,
} as CSSProperties;

export interface FolioHeroProps {
  isSignedIn: boolean;
  workspacePath: string;
}

export function FolioHero({ isSignedIn, workspacePath }: FolioHeroProps) {
  return (
    <section
      id="top"
      style={MOTION_VARS}
      aria-labelledby="folio-hero-title"
      className="folio-bg folio-hero relative isolate overflow-x-clip pt-16"
    >
      <HeroFloor />
      <div className="folio-frame mx-auto grid max-w-7xl items-center gap-6 pt-8 pb-12 lg:min-h-[inherit] lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)] lg:gap-10 lg:py-10 xl:gap-14">
        <HeroCopy isSignedIn={isSignedIn} workspacePath={workspacePath} />
        <CoreVisual />
      </div>
    </section>
  );
}
