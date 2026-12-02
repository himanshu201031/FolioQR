export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** cubic ease-in-out on 0…1 */
export const eio = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
/** eased progress of t through [a, b]: 0 before, 1 after */
export const seg = (t: number, a: number, b: number) => eio(clamp((t - a) / (b - a)));
