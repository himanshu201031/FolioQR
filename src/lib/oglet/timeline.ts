import type { AuthShowcaseMode } from './content';
import { DEMO_EMAIL_FIX, DEMO_EMAIL_TYPO, DEMO_NAME, PASSWORD_LENGTH } from './content';
import { clamp } from './math';

export const LOOP = 18;
export const PHONE_WIDTH = 400;

export const SIGNUP_TAPS: readonly (readonly [t: number, x: number, y: number])[] = [
  [1.4, 200, 400], // the name field
  [2.7, 200, 486], // the email field
  [4.4, 200, 677], // "Create account": email check
  [6.3, 300, 486], // back to the email, after its text
  [7.2, 200, 588], // the password field
  [8.7, 200, 677], // "Create account" again
];

export const SIGNIN_TAPS: readonly (readonly [t: number, x: number, y: number])[] = [
  [1.5, 200, 424], // the email field
  [4.4, 200, 629], // "Sign in": email check
  [6.3, 300, 424], // back to the email, after its text
  [7.2, 200, 526], // the password field
  [8.7, 200, 629], // "Sign in" again
];

export const AT = {
  error: 4.55,
  errorEnd: 6.6,
  fixed: 6.9,
  loading: 8.85,
  done: 9.8,
  title: 9.9,
  doneEnd: 17.2,
  fadeOut: 17.4,
} as const;

export const STILL_AT = 12;
export const HOPS = [9.8, 10.45, 11.1];
export const PRESSES = [4.45, 8.75];

export interface Beat {
  n: number;
  e: string;
  p: number;
  focus: number; // 0: name (signup only), 1: email, 2: password, or -1
  err: boolean;
  errK: number;
  valid: boolean;
  load: boolean;
  done: boolean;
}

export function beat(t: number, mode: AuthShowcaseMode): Beat {
  if (mode === 'signin') {
    const e1 = Math.floor(clamp((t - 1.7) / 1.4) * DEMO_EMAIL_TYPO.length);
    const e2 = Math.floor(clamp((t - 6.5) / 0.4) * DEMO_EMAIL_FIX.length);
    const e = DEMO_EMAIL_TYPO.slice(0, e1) + DEMO_EMAIL_FIX.slice(0, e2);
    const p = Math.floor(clamp((t - 7.4) / 1.0) * PASSWORD_LENGTH);
    const focus =
      t >= 1.5 && t < 4.4 ? 1 : t >= 6.3 && t < 7.2 ? 1 : t >= 7.2 && t < 8.7 ? 2 : -1;
    const err = t >= AT.error && t < AT.errorEnd;
    const errK = clamp((t - AT.error) / 0.15) * (1 - clamp((t - 6.4) / 0.3));
    const valid = t >= AT.fixed;
    const load = t >= AT.loading && t < AT.done;
    const done = t >= AT.done && t < AT.doneEnd;
    return { n: 0, e, p, focus, err, errK, valid, load, done };
  }

  const n = Math.floor(clamp((t - 1.6) / 0.7) * DEMO_NAME.length);
  const e1 = Math.floor(clamp((t - 2.9) / 1.1) * DEMO_EMAIL_TYPO.length);
  const e2 = Math.floor(clamp((t - 6.5) / 0.4) * DEMO_EMAIL_FIX.length);
  const e = DEMO_EMAIL_TYPO.slice(0, e1) + DEMO_EMAIL_FIX.slice(0, e2);
  const p = Math.floor(clamp((t - 7.4) / 1.0) * PASSWORD_LENGTH);
  const focus =
    t >= 1.4 && t < 2.7
      ? 0
      : t >= 2.7 && t < 4.4
        ? 1
        : t >= 6.3 && t < 7.2
          ? 1
          : t >= 7.2 && t < 8.7
            ? 2
            : -1;
  const err = t >= AT.error && t < AT.errorEnd;
  const errK = clamp((t - AT.error) / 0.15) * (1 - clamp((t - 6.4) / 0.3));
  const valid = t >= AT.fixed;
  const load = t >= AT.loading && t < AT.done;
  const done = t >= AT.done && t < AT.doneEnd;
  return { n, e, p, focus, err, errK, valid, load, done };
}
