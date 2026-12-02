/**
 * Self-contained vector Lottie (Bodymovin v5.7) animation data for FolioQR's
 * optical QR scanner reticle and sweeping scan beam. Zero gradients or external URLs.
 */

type RgbaTuple = [number, number, number, number];

function hexToRgbaTuple(hex: string): RgbaTuple {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.114, 0.306, 0.847, 1];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [Number(r.toFixed(3)), Number(g.toFixed(3)), Number(b.toFixed(3)), 1];
}

function cornerShape(name: string, points: Array<[number, number]>, color: RgbaTuple) {
  return {
    ty: 'gr',
    nm: name,
    it: [
      {
        ty: 'sh',
        nm: `${name} Path`,
        ks: {
          a: 0,
          k: {
            c: false,
            v: points,
            i: points.map(() => [0, 0]),
            o: points.map(() => [0, 0]),
          },
        },
      },
      {
        ty: 'st',
        nm: `${name} Stroke`,
        c: { a: 0, k: color },
        o: { a: 0, k: 100 },
        w: { a: 0, k: 2.75 },
        lc: 2,
        lj: 2,
      },
      {
        ty: 'tr',
        p: { a: 0, k: [0, 0] },
        a: { a: 0, k: [0, 0] },
        s: { a: 0, k: [100, 100] },
        r: { a: 0, k: 0 },
        o: { a: 0, k: 100 },
      },
    ],
  };
}

export function createQrScannerAnimationData(accentHex = '#68EF3F'): Record<string, unknown> {
  const accent = hexToRgbaTuple(accentHex);

  return {
    v: '5.7.4',
    fr: 60,
    ip: 0,
    op: 150,
    w: 160,
    h: 160,
    nm: 'folioqr-optical-scanner',
    ddd: 0,
    assets: [],
    layers: [
      // Layer 1: Soft solid-tint optical wake trail following the beam
      {
        ddd: 0,
        ind: 1,
        ty: 4,
        nm: 'Scan Trail',
        sr: 1,
        ks: {
          o: {
            a: 1,
            k: [
              { t: 0, s: [0], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 16, s: [14], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 98, s: [14], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 118, s: [0], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 150, s: [0] },
            ],
          },
          r: { a: 0, k: 0 },
          p: {
            a: 1,
            k: [
              {
                t: 0,
                s: [80, 18, 0],
                i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
                o: { x: [0.58, 0.58, 0.58], y: [0, 0, 0] },
              },
              {
                t: 118,
                s: [80, 134, 0],
                i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
                o: { x: [0.58, 0.58, 0.58], y: [0, 0, 0] },
              },
              { t: 150, s: [80, 134, 0] },
            ],
          },
          a: { a: 0, k: [0, 0, 0] },
          s: { a: 0, k: [100, 100, 100] },
        },
        ao: 0,
        shapes: [
          {
            ty: 'gr',
            nm: 'Trail Band',
            it: [
              {
                ty: 'rc',
                d: 1,
                s: { a: 0, k: [118, 12] },
                p: { a: 0, k: [0, 0] },
                r: { a: 0, k: 2 },
              },
              {
                ty: 'fl',
                c: { a: 0, k: accent },
                o: { a: 0, k: 100 },
                r: 1,
              },
              {
                ty: 'tr',
                p: { a: 0, k: [0, 0] },
                a: { a: 0, k: [0, 0] },
                s: { a: 0, k: [100, 100] },
                r: { a: 0, k: 0 },
                o: { a: 0, k: 100 },
              },
            ],
          },
        ],
        ip: 0,
        op: 150,
        st: 0,
      },

      // Layer 2: Precision laser scan line
      {
        ddd: 0,
        ind: 2,
        ty: 4,
        nm: 'Scan Beam',
        sr: 1,
        ks: {
          o: {
            a: 1,
            k: [
              { t: 0, s: [0], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 14, s: [92], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 102, s: [92], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 118, s: [0], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 150, s: [0] },
            ],
          },
          r: { a: 0, k: 0 },
          p: {
            a: 1,
            k: [
              {
                t: 0,
                s: [80, 22, 0],
                i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
                o: { x: [0.58, 0.58, 0.58], y: [0, 0, 0] },
              },
              {
                t: 118,
                s: [80, 138, 0],
                i: { x: [0.42, 0.42, 0.42], y: [1, 1, 1] },
                o: { x: [0.58, 0.58, 0.58], y: [0, 0, 0] },
              },
              { t: 150, s: [80, 138, 0] },
            ],
          },
          a: { a: 0, k: [0, 0, 0] },
          s: { a: 0, k: [100, 100, 100] },
        },
        ao: 0,
        shapes: [
          {
            ty: 'gr',
            nm: 'Beam Bar',
            it: [
              {
                ty: 'rc',
                d: 1,
                s: { a: 0, k: [122, 2.2] },
                p: { a: 0, k: [0, 0] },
                r: { a: 0, k: 1.1 },
              },
              {
                ty: 'fl',
                c: { a: 0, k: accent },
                o: { a: 0, k: 100 },
                r: 1,
              },
              {
                ty: 'tr',
                p: { a: 0, k: [0, 0] },
                a: { a: 0, k: [0, 0] },
                s: { a: 0, k: [100, 100] },
                r: { a: 0, k: 0 },
                o: { a: 0, k: 100 },
              },
            ],
          },
        ],
        ip: 0,
        op: 150,
        st: 0,
      },

      // Layer 3: Optical corner reticles with gentle lock-on breathing
      {
        ddd: 0,
        ind: 3,
        ty: 4,
        nm: 'Corner Reticles',
        sr: 1,
        ks: {
          o: {
            a: 1,
            k: [
              { t: 0, s: [65], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 58, s: [100], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 120, s: [65], i: { x: [0.4], y: [1] }, o: { x: [0.6], y: [0] } },
              { t: 150, s: [65] },
            ],
          },
          r: { a: 0, k: 0 },
          p: { a: 0, k: [80, 80, 0] },
          a: { a: 0, k: [80, 80, 0] },
          s: {
            a: 1,
            k: [
              {
                t: 0,
                s: [100, 100, 100],
                i: { x: [0.4, 0.4, 0.4], y: [1, 1, 1] },
                o: { x: [0.6, 0.6, 0.6], y: [0, 0, 0] },
              },
              {
                t: 58,
                s: [97.5, 97.5, 100],
                i: { x: [0.4, 0.4, 0.4], y: [1, 1, 1] },
                o: { x: [0.6, 0.6, 0.6], y: [0, 0, 0] },
              },
              {
                t: 120,
                s: [100, 100, 100],
                i: { x: [0.4, 0.4, 0.4], y: [1, 1, 1] },
                o: { x: [0.6, 0.6, 0.6], y: [0, 0, 0] },
              },
              { t: 150, s: [100, 100, 100] },
            ],
          },
        },
        ao: 0,
        shapes: [
          cornerShape('Top Left', [[10, 26], [10, 10], [26, 10]], accent),
          cornerShape('Top Right', [[134, 10], [150, 10], [150, 26]], accent),
          cornerShape('Bottom Right', [[150, 134], [150, 150], [134, 150]], accent),
          cornerShape('Bottom Left', [[26, 150], [10, 150], [10, 134]], accent),
        ],
        ip: 0,
        op: 150,
        st: 0,
      },
    ],
  };
}
