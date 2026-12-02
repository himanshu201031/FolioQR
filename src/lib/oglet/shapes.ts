/**
 * A smooth closed shape around (0, 0) as an SVG path: the radius f(angle) is sampled at N points and joined by
 * Catmull-Rom curves (written as cubic Béziers), coordinates rounded to one decimal.
 */
export function polar(f: (a: number) => number, N = 96): string {
  const P: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const r = f(a);
    P.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < N; i++) {
    const p0 = P[(i - 1 + N) % N],
      p1 = P[i],
      p2 = P[(i + 1) % N],
      p3 = P[(i + 2) % N];
    d +=
      `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ` +
      `${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ` +
      `${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + 'Z';
}
