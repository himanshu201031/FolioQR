// The crew: five flat characters drawn in SVG, in phone px (the screen is 400 × 860, (0, 0) at its top left).
// Palette harmonized to FolioQR's Obsidian & Neon Green bento theme.
import { polar } from './shapes';

export const INK = '#15121c'; // lines, pupils, the open mouth
export const INK_RGB = '21,18,28'; // the same ink, for the mouth's fill alpha
export const EYE_WHITE = '#ffffff';
export const TONGUE = '#ff6b8a';
export const STAR_ACCENT = '#68EF3F'; // neon green sparkles visible on dark obsidian screen
export const SWEAT_COLOR = '#A9B2FF'; // soft cobalt-ice sweat clearly visible on dark screen
export const HEART_COLOR = '#FF77B4'; // magenta-pink heart clearly visible on dark screen

export type Eye = readonly [x: number, y: number, r: number];

export interface Member {
  id: string;
  layer: 'back' | 'front';
  x: number;
  y: number;
  rot: number;
  color: string;
  body: string;
  eyes: readonly Eye[];
  mouth: readonly [x: number, y: number, w: number];
  delay: number;
}

export const CREW: readonly Member[] = [
  {
    id: 'cookie', // marigold scalloped cookie
    layer: 'back',
    x: 68,
    y: 150,
    rot: 14,
    color: '#f2b705',
    body: polar((a) => 80 * (1 + 0.075 * Math.pow(Math.abs(Math.cos(a * 6)), 0.6)) - 6),
    eyes: [
      [-6, 4, 22],
      [42, -6, 19],
    ],
    mouth: [20, 42, 20],
    delay: 0.15,
  },
  {
    id: 'bean', // electric cobalt bean (matches website cobalt #2E43FF)
    layer: 'back',
    x: 340,
    y: 150,
    rot: -12,
    color: '#2E43FF',
    body: 'M-50 -95 A50 50 0 0 1 50 -95 L50 95 A50 50 0 0 1 -50 95Z',
    eyes: [
      [-18, -40, 17],
      [18, -44, 17],
    ],
    mouth: [0, -4, 14],
    delay: 0.3,
  },
  {
    id: 'sun', // emerald spiky cyclops sun (matches website emerald)
    layer: 'back',
    x: 206,
    y: 178,
    rot: 0,
    color: '#2f9e57',
    body: polar(
      (a) => 50 + 14 * Math.pow(Math.max(0, Math.cos(a * 5 + Math.PI / 2)), 3) * 1.4 - 4,
      120
    ),
    eyes: [[0, 0, 20]],
    mouth: [0, 26, 9],
    delay: 0.45,
  },
  {
    id: 'wobble', // magenta-pink wobble (matches website magenta #FF77B4)
    layer: 'front',
    x: 34,
    y: 820,
    rot: 18,
    color: '#FF77B4',
    body: polar((a) => 88 * (1 + 0.07 * Math.sin(a * 4 + 0.5) + 0.05 * Math.sin(a * 7))),
    eyes: [
      [-10, -6, 18],
      [30, -10, 15],
    ],
    mouth: [12, 34, 14],
    delay: 0.6,
  },
  {
    id: 'pebble', // copper-orange lumpy pebble (matches website copper)
    layer: 'front',
    x: 350,
    y: 870,
    rot: -8,
    color: '#ef6b2f',
    body: polar((a) => 128 * (1 + 0.06 * Math.sin(a * 2 + 1) + 0.04 * Math.sin(a * 3 + 2))),
    eyes: [
      [-52, -70, 24],
      [2, -78, 24],
    ],
    mouth: [-24, -30, 22],
    delay: 0.75,
  },
];

// little plus-shaped sparkles behind the form: [x, y, arm length]
export const STARS: readonly (readonly [x: number, y: number, r: number])[] = [
  [110, 250, 9],
  [300, 268, 7],
  [372, 330, 8],
  [24, 420, 6],
  [384, 470, 7],
  [60, 600, 7],
];

const rightEye = (m: Member) => m.eyes[m.eyes.length - 1];

/** the sweat drop's top, above the right eye's outer edge (it then runs down 14 px) */
export const sweatAt = (m: Member): [number, number] => {
  const R = rightEye(m);
  return [R[0] + R[2] + 8, R[1] - R[2] - 4];
};

/** the heart's start, right of the mouth (it then floats up 22 px) */
export const heartAt = (m: Member): [number, number] => [
  m.mouth[0] + m.mouth[2] + 16,
  m.mouth[1] - 6,
];

/** three short slanted blush lines under each eye */
export function blushPath(m: Member): string {
  const L = m.eyes[0],
    R = rightEye(m);
  const bl = (x: number, y: number) =>
    `M${x - 9} ${y + 5}l4 -6M${x - 2} ${y + 5}l4 -6M${x + 5} ${y + 5}l4 -6`;
  return bl(L[0], L[1] + L[2] + 8) + (m.eyes.length > 1 ? bl(R[0], R[1] + R[2] + 8) : '');
}

export const SWEAT_PATH = 'M0 0 C-6 9 -5 15 0 15 C5 15 6 9 0 0Z';
export const HEART_PATH = 'M0 4C-2 0 -8 -1 -8 4C-8 8 -3 11 0 14C3 11 8 8 8 4C8 -1 2 0 0 4Z';

/** a closed eye smiling (^): shown instead of the eye when the crew is happy */
export const happyPath = (r: number) =>
  `M${-r * 0.72} ${r * 0.2} Q0 ${-r * 0.8} ${r * 0.72} ${r * 0.2}`;

/** the brow above an eye: shown when the crew is worried */
export const browPath = (r: number) =>
  `M${-r * 0.75} ${-r - 9} Q0 ${-r - 13} ${r * 0.75} ${-r - 9}`;

/** a plus-shaped sparkle */
export const starPath = (r: number) => `M0 ${-r}V${r}M${-r} 0H${r}`;
