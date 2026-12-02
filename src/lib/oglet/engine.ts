import {
  DEMO_NAME,
  PASSWORD_DOT,
  PASSWORD_LENGTH,
  getShowcaseCopy,
  type AuthShowcaseMode,
} from './content';
import { CREW, INK_RGB, STARS, heartAt, sweatAt, type Member } from './cast';
import { clamp, eio, lerp, seg } from './math';
import { SPRINGS, spring, step, type Spring } from './spring';
import {
  AT,
  HOPS,
  LOOP,
  PHONE_WIDTH,
  PRESSES,
  SIGNIN_TAPS,
  SIGNUP_TAPS,
  beat,
} from './timeline';

export interface LiveShowcaseState {
  active: boolean;
  name: string;
  email: string;
  passwordLength: number;
  focusField: 'name' | 'email' | 'password' | null;
  emailError: boolean;
  emailErrorText?: string;
  emailValid: boolean;
  loading: boolean;
  done: boolean;
}

interface EyeRig {
  x: number;
  y: number;
  r: number;
  white: SVGCircleElement;
  clip: SVGCircleElement;
  pupil: SVGCircleElement;
  lid: SVGRectElement;
  happy: SVGPathElement;
  brow: SVGPathElement;
  px: number;
  py: number;
  vx: number;
  vy: number;
}

interface Rig {
  m: Member;
  root: SVGGElement;
  face: SVGGElement;
  eyes: EyeRig[];
  mouth: SVGPathElement;
  sweat: SVGPathElement;
  blush: SVGPathElement;
  heart: SVGPathElement;
  tongue: SVGEllipseElement;
  sweatAt: [number, number];
  heartAt: [number, number];
  hop: Spring;
  lean: Spring;
  shake: Spring;
  sq: Spring;
  turnX: Spring;
  turnY: Spring;
}

const make = (s: readonly [number, number]) => spring(s[0], s[1]);

export function run(
  root: HTMLElement,
  mode: AuthShowcaseMode,
  still?: number,
  getLiveState?: () => LiveShowcaseState | null
): () => void {
  const copy = getShowcaseCopy(mode);
  const taps = mode === 'signin' ? SIGNIN_TAPS : SIGNUP_TAPS;

  const one = <E extends Element>(part: string, scope: ParentNode = root) =>
    scope.querySelector<E>(`[data-part="${part}"]`);
  const all = <E extends Element>(part: string) => [
    ...root.querySelectorAll<E>(`[data-part="${part}"]`),
  ];

  const nameField = root.querySelector<HTMLElement>('[data-field-kind="name"]');
  const emailField = root.querySelector<HTMLElement>('[data-field-kind="email"]')!;
  const passwordField = root.querySelector<HTMLElement>('[data-field-kind="password"]')!;

  const fieldSlots = [nameField, emailField, passwordField] as const;
  const placeholders = fieldSlots.map((f) => (f ? one<HTMLElement>('placeholder', f) : null));
  const values = fieldSlots.map((f) => (f ? one<HTMLElement>('value', f) : null));
  const carets = fieldSlots.map((f) => (f ? one<HTMLElement>('caret', f) : null));

  const check = one<HTMLElement>('check')!;
  const error = one<HTMLElement>('error')!;
  const strength = one<HTMLElement>('strength')!;
  const button = one<HTMLElement>('button')!;
  const label = one<HTMLElement>('button-label')!;
  const spinner = one<SVGSVGElement>('spinner')!;
  const title = one<HTMLElement>('title')!;
  const subtitle = one<HTMLElement>('subtitle')!;
  const tap = one<HTMLElement>('tap')!;
  const stars = all<SVGGElement>('star');

  const rigs: Rig[] = CREW.map((m) => {
    const g = root.querySelector<SVGGElement>(`[data-member="${m.id}"]`)!;
    return {
      m,
      root: g,
      face: one<SVGGElement>('face', g)!,
      eyes: [...g.querySelectorAll<SVGGElement>('[data-part="eye"]')].map((eg, k) => ({
        x: m.eyes[k][0],
        y: m.eyes[k][1],
        r: m.eyes[k][2],
        white: one<SVGCircleElement>('white', eg)!,
        clip: one<SVGCircleElement>('clip', eg)!,
        pupil: one<SVGCircleElement>('pupil', eg)!,
        lid: one<SVGRectElement>('lid', eg)!,
        happy: one<SVGPathElement>('happy', eg)!,
        brow: one<SVGPathElement>('brow', eg)!,
        px: 0,
        py: 0,
        vx: 0,
        vy: 0,
      })),
      mouth: one<SVGPathElement>('mouth', g)!,
      sweat: one<SVGPathElement>('sweat', g)!,
      blush: one<SVGPathElement>('blush', g)!,
      heart: one<SVGPathElement>('heart', g)!,
      tongue: one<SVGEllipseElement>('tongue', g)!,
      sweatAt: sweatAt(m),
      heartAt: heartAt(m),
      hop: make(SPRINGS.hop),
      lean: make(SPRINGS.lean),
      shake: make(SPRINGS.shake),
      sq: make(SPRINGS.squash),
      turnX: make(SPRINGS.turn),
      turnY: make(SPRINGS.turn),
    };
  });

  const worry = make(SPRINGS.worry);
  const joy = make(SPRINGS.joy);
  const relief = make(SPRINGS.relief);

  let start: number | null = null;
  let last: number | null = null;
  let prev: number | null = null;
  const look = [200, 420];

  // Edge tracking for live user interaction
  let prevLiveActive = false;
  let prevLiveErr = false;
  let prevLiveValid = false;
  let prevLiveDone = false;
  let liveErrorAt = -99;
  let liveDoneAt = -99;
  let prevLiveT = 0;

  const text = (el: Element | null, s: string) => {
    if (el) el.textContent = s;
  };

  const caretAt = (i: number): [number, number] => {
    const caret = carets[i];
    if (!caret) return [200, 440];
    const k = caret.getBoundingClientRect();
    const p = root.getBoundingClientRect();
    const sc = p.width / PHONE_WIDTH || 1;
    return [(k.left - p.left) / sc, (k.top - p.top) / sc + 10];
  };

  const draw = (now: number) => {
    const T = now / 1000;
    if (start === null) start = T;
    const dt = last === null ? 1 / 60 : Math.min(0.05, T - last);
    last = T;

    const live = getLiveState ? getLiveState() : null;
    const isLive = Boolean(live?.active);
    const blinkC = Math.floor(T * 2) % 2;

    if (isLive && live) {
      if (!prevLiveActive) {
        prevLiveErr = false;
        prevLiveValid = false;
        prevLiveDone = false;
        liveErrorAt = -99;
        liveDoneAt = -99;
        prevLiveT = T;
      }

      const nameShown = live.name.slice(-22);
      const emailShown = live.email.slice(-24);
      const pwdLen = Math.min(live.passwordLength, 16);

      text(values[0], nameShown);
      if (placeholders[0]) placeholders[0].hidden = Boolean(nameShown);
      text(values[1], emailShown);
      if (placeholders[1]) placeholders[1].hidden = Boolean(emailShown);
      text(values[2], PASSWORD_DOT.repeat(pwdLen));
      if (placeholders[2]) placeholders[2].hidden = pwdLen > 0;

      const focusIdx =
        live.focusField === 'name'
          ? 0
          : live.focusField === 'email'
            ? 1
            : live.focusField === 'password'
              ? 2
              : -1;

      [0, 1, 2].forEach((i) => {
        const caret = carets[i];
        const field = fieldSlots[i];
        if (caret) caret.style.opacity = String(focusIdx === i ? blinkC : 0);
        if (field) {
          field.dataset.state =
            i === 1 && live.emailError ? 'error' : focusIdx === i ? 'focus' : '';
        }
      });

      if (live.emailError && !prevLiveErr) {
        liveErrorAt = T;
      }
      if (live.done && !prevLiveDone) {
        liveDoneAt = T;
      }

      {
        const u = clamp((T - liveErrorAt) / 0.55);
        emailField.style.transform = `translateX(${(
          Math.sin(u * Math.PI * 5) *
          8 *
          (1 - u)
        ).toFixed(2)}px)`;
      }

      text(error, live.emailErrorText || copy.error);
      error.style.opacity = live.emailError ? '1' : '0';
      check.style.opacity = live.emailValid ? '1' : '0';
      check.style.transform = `scale(${live.emailValid ? 1 : 0.5})`;

      const strengthPct = clamp(pwdLen / PASSWORD_LENGTH) * 100;
      strength.style.width = `${strengthPct}%`;
      strength.dataset.level = pwdLen < 4 ? 'weak' : 'strong';

      button.style.transform = live.loading ? 'scale(0.97)' : 'scale(1)';
      spinner.dataset.on = String(live.loading);
      spinner.style.transform = `rotate(${T * 540}deg)`;
      text(
        label,
        live.done ? copy.buttonDone : live.loading ? copy.buttonLoading : copy.button
      );
      button.dataset.done = String(live.done);

      const firstName = live.name.trim().split(/\s+/)[0] || DEMO_NAME;
      const doneTitle =
        mode === 'signup' ? `You're in, ${firstName}!` : copy.titleDone;
      text(title, live.done ? doneTitle : copy.title);
      title.style.filter = 'none';
      text(
        subtitle,
        live.done
          ? copy.subtitleDone
          : live.emailError
            ? copy.subtitleError
            : copy.subtitle
      );

      let tg: [number, number] = [200, 480];
      if (focusIdx >= 0) tg = caretAt(focusIdx);
      if (live.loading) tg = [200, mode === 'signin' ? 629 : 677];
      if (live.done) tg = [200, 300];
      look[0] += (tg[0] - look[0]) * Math.min(1, dt * 6);
      look[1] += (tg[1] - look[1]) * Math.min(1, dt * 6);

      tap.style.opacity = '0';

      step(worry, live.emailError ? 1 : 0, dt);
      step(joy, live.done ? 1 : 0, dt);
      step(relief, live.emailValid && !live.done ? 1 : 0, dt);
      const er = clamp(worry.x, 0, 1.2);
      const jy = clamp(joy.x, 0, 1.2);
      const okk = clamp(relief.x, 0, 1.2);

      rigs.forEach((c, ci) => {
        const m = c.m;
        if (live.emailError && !prevLiveErr) {
          c.shake.v += (ci % 2 ? -1 : 1) * 260;
          c.sq.v -= 7;
        }
        if (live.emailValid && !prevLiveValid) {
          c.sq.v += 4;
        }
        for (const offset of [0, 0.65, 1.3]) {
          const hopAt = liveDoneAt + offset + ci * 0.07;
          if (prevLiveT < hopAt && T >= hopAt) {
            c.hop.v -= 420;
            c.sq.v -= 10;
          }
        }
        step(c.hop, 0, dt);
        step(c.shake, 0, dt);
        step(c.sq, 0, dt);

        const dx = look[0] - m.x;
        const dy = look[1] - m.y;
        step(c.lean, clamp(dx / 300, -1, 1) * 5, dt);

        const vy = c.hop.v;
        const stretch = clamp(-vy / 1800, -0.12, 0.14) + c.sq.x * 0.012;
        const sx = (1 - stretch * 0.6) * (1 + Math.sin(T * 2 + ci) * 0.012);
        const sy =
          (1 + stretch) * (1 - er * 0.04) * (1 + Math.sin(T * 2 + ci + 1) * 0.012);
        c.root.setAttribute(
          'transform',
          `translate(${m.x} ${m.y + c.hop.x * 0.06}) rotate(${
            m.rot + c.lean.x + c.shake.x * 0.06 + Math.sin(T * 1.1 + ci) * 1.2
          }) scale(${sx.toFixed(4)},${sy.toFixed(4)})`
        );

        const ang = (-m.rot * Math.PI) / 180;
        const rx0 = dx * Math.cos(ang) - dy * Math.sin(ang);
        const ry0 = dx * Math.sin(ang) + dy * Math.cos(ang);
        const dd = Math.hypot(rx0, ry0) || 1;
        step(c.turnX, (rx0 / dd) * 7, dt);
        step(c.turnY, (ry0 / dd) * 5, dt);
        c.face.setAttribute(
          'transform',
          `translate(${c.turnX.x.toFixed(2)} ${c.turnY.x.toFixed(2)})`
        );

        c.eyes.forEach((e, k) => {
          const ex = look[0] - (m.x + e.x);
          const ey = look[1] - (m.y + e.y);
          const rx = ex * Math.cos(ang) - ey * Math.sin(ang);
          const ry = ex * Math.sin(ang) + ey * Math.cos(ang);
          const d = Math.hypot(rx, ry) || 1;
          const reach = e.r * 0.42;
          const tx = (rx / d) * reach * Math.min(1, d / 70);
          const ty = (ry / d) * reach * Math.min(1, d / 70);
          e.vx += (140 * (tx - e.px) - 8.5 * e.vx) * dt;
          e.vy += (140 * (ty - e.py) - 8.5 * e.vy) * dt + c.hop.v * 0.0016;
          e.vx += c.shake.v * 0.0012;
          e.px += e.vx * dt;
          e.py += e.vy * dt;
          const pr = Math.hypot(e.px, e.py);
          if (pr > reach * 1.15) {
            e.px *= (reach * 1.15) / pr;
            e.py *= (reach * 1.15) / pr;
          }
          const pupR = e.r * (0.52 - 0.12 * er + 0.04 * okk);
          e.pupil.setAttribute('cx', e.px.toFixed(2));
          e.pupil.setAttribute('cy', e.py.toFixed(2));
          e.pupil.setAttribute('r', pupR.toFixed(2));

          const ph = (T + ci * 0.83) % 4.6;
          const bl = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
          const lidH = Math.max(bl, er * 0.3);
          e.lid.setAttribute('height', ((2 * e.r + 4) * lidH).toFixed(2));

          const hj = clamp(jy);
          [e.white, e.pupil, e.lid].forEach((z) =>
            z.setAttribute('opacity', (1 - hj).toFixed(3))
          );
          e.happy.setAttribute('opacity', hj.toFixed(3));

          const big = 1 + er * 0.1;
          e.white.setAttribute('r', String(e.r * big));
          e.clip.setAttribute('r', String(e.r * big + 1.5));
          const side = c.eyes.length === 1 ? 0 : k === 0 ? 1 : -1;
          e.brow.setAttribute('opacity', clamp(er).toFixed(3));
          e.brow.setAttribute(
            'transform',
            `translate(0 ${(-3 * er).toFixed(2)}) rotate(${(side * -18 * er).toFixed(2)})`
          );
        });

        const sw = (T * 0.9 + ci * 0.3) % 1;
        c.sweat.setAttribute(
          'transform',
          `translate(${c.sweatAt[0]} ${(c.sweatAt[1] + sw * 14).toFixed(1)})`
        );
        c.sweat.setAttribute('opacity', (clamp(er) * (1 - sw)).toFixed(3));
        c.blush.setAttribute('opacity', (clamp(jy) * 0.9).toFixed(3));

        const hf = (T * 0.7 + ci * 0.37) % 1;
        c.heart.setAttribute(
          'transform',
          `translate(${(c.heartAt[0] + Math.sin(hf * 6) * 3).toFixed(1)} ${(
            c.heartAt[1] -
            hf * 22
          ).toFixed(1)}) scale(${(0.8 + 0.3 * hf).toFixed(2)})`
        );
        c.heart.setAttribute('opacity', (clamp(jy) * Math.sin(Math.PI * hf)).toFixed(3));

        const [mx, my, mw] = m.mouth;
        const sm =
          lerp(0.25, -0.85, clamp(er)) * (1 - Math.max(okk * 0.7, jy)) +
          Math.max(okk * 0.55, jy);
        const op = clamp(jy);
        const w = mw * (1 + 0.15 * jy - 0.15 * er);
        const cy1 = my + w * 0.85 * sm + op * w * 0.5;
        const cy2 = my + op * w * 0.25;
        c.mouth.setAttribute(
          'd',
          `M${(mx - w).toFixed(1)} ${my} Q${mx} ${cy1.toFixed(1)} ${(mx + w).toFixed(
            1
          )} ${my} Q${mx} ${cy2.toFixed(1)} ${(mx - w).toFixed(1)} ${my}Z`
        );
        c.mouth.setAttribute('fill', `rgba(${INK_RGB},${op.toFixed(3)})`);
        c.tongue.setAttribute('cx', String(mx));
        c.tongue.setAttribute('cy', (my + w * 0.6 * op).toFixed(1));
        c.tongue.setAttribute('opacity', (op * 0.9).toFixed(3));
        c.tongue.setAttribute('rx', (w * 0.45 * op).toFixed(2));
      });

      stars.forEach((g, i) => {
        const s = STARS[i];
        const tw = 0.75 + 0.25 * Math.sin(T * 3 + i * 1.7);
        const b = 1 + jy * (0.6 + 0.4 * Math.sin(T * 9 + i));
        g.setAttribute(
          'transform',
          `translate(${s[0]} ${s[1]}) rotate(${T * 20 + i * 30}) scale(${tw * b})`
        );
      });

      root.style.opacity = '1';
      prevLiveActive = true;
      prevLiveErr = live.emailError;
      prevLiveValid = live.emailValid;
      prevLiveDone = live.done;
      prevLiveT = T;
      return;
    }

    if (prevLiveActive) {
      start = T;
      prev = 0;
      prevLiveActive = false;
    }

    const t = (T - start) % LOOP;
    const S = beat(t, mode);

    // the form
    text(values[0], DEMO_NAME.slice(0, S.n));
    if (placeholders[0]) placeholders[0].hidden = !!S.n;
    text(values[1], S.e);
    if (placeholders[1]) placeholders[1].hidden = !!S.e;
    text(values[2], PASSWORD_DOT.repeat(S.p));
    if (placeholders[2]) placeholders[2].hidden = !!S.p;
    [0, 1, 2].forEach((i) => {
      const caret = carets[i];
      const field = fieldSlots[i];
      if (caret) caret.style.opacity = String(S.focus === i ? blinkC : 0);
      if (field) {
        field.dataset.state = i === 1 && S.err ? 'error' : S.focus === i ? 'focus' : '';
      }
    });
    {
      const u = clamp((t - AT.error) / 0.55);
      emailField.style.transform = `translateX(${(
        Math.sin(u * Math.PI * 5) *
        8 *
        (1 - u)
      ).toFixed(2)}px)`;
    }
    text(error, copy.error);
    error.style.opacity = String(S.errK);
    check.style.opacity = S.valid ? '1' : '0';
    check.style.transform = `scale(${S.valid ? 1 : 0.5})`;
    strength.style.width = (S.p / PASSWORD_LENGTH) * 100 + '%';
    strength.dataset.level = S.p < 4 ? 'weak' : 'strong';
    const pr = Math.max(
      0,
      1 - Math.min(Math.abs(t - PRESSES[0]), Math.abs(t - PRESSES[1])) / 0.12
    );
    button.style.transform = `scale(${1 - 0.05 * pr})`;
    spinner.dataset.on = String(S.load);
    spinner.style.transform = `rotate(${T * 540}deg)`;
    text(label, S.done ? copy.buttonDone : S.load ? copy.buttonLoading : copy.button);
    button.dataset.done = String(S.done);
    const tw = Math.max(0, 1 - Math.abs(t - AT.title) / 0.25);
    text(title, t > AT.title && t < AT.doneEnd ? copy.titleDone : copy.title);
    title.style.filter = tw > 0.02 ? `blur(${tw * 8}px)` : 'none';
    text(
      subtitle,
      t > AT.title && t < AT.doneEnd
        ? copy.subtitleDone
        : t > AT.error && t < AT.errorEnd
          ? copy.subtitleError
          : copy.subtitle
    );

    let tg: [number, number] = [200, 520];
    for (const [tt, x, y] of taps) if (t >= tt) tg = [x, y];
    if (S.focus >= 0) tg = caretAt(S.focus);
    if (S.done) tg = [200, 300];
    look[0] += (tg[0] - look[0]) * Math.min(1, dt * 6);
    look[1] += (tg[1] - look[1]) * Math.min(1, dt * 6);

    let tp = false;
    for (const [tt, x, y] of taps) {
      const u = (t - tt) / 0.45;
      if (u > 0 && u < 1) {
        tap.style.left = x - 22 + 'px';
        tap.style.top = y - 22 + 'px';
        tap.style.opacity = String(Math.sin(Math.PI * u));
        tap.style.transform = `scale(${0.6 + 0.6 * u})`;
        tp = true;
      }
    }
    if (!tp) tap.style.opacity = '0';

    const fadeOut = 1 - seg(t, AT.fadeOut, LOOP);
    step(worry, S.err ? 1 : 0, dt);
    step(joy, S.done ? 1 : 0, dt);
    step(relief, S.valid && !S.done ? 1 : 0, dt);
    const er = clamp(worry.x, 0, 1.2);
    const jy = clamp(joy.x, 0, 1.2);
    const okk = clamp(relief.x, 0, 1.2);
    const pt = prev ?? t;
    prev = t;
    const crossed = (x: number) => pt < x && t >= x;

    rigs.forEach((c, ci) => {
      const m = c.m;
      if (crossed(AT.error + ci * 0.04)) {
        c.shake.v += (ci % 2 ? -1 : 1) * 260;
        c.sq.v -= 7;
      }
      if (crossed(AT.fixed + ci * 0.05)) {
        c.sq.v += 4;
      }
      for (const h of HOPS)
        if (crossed(h + ci * 0.07)) {
          c.hop.v -= 420;
          c.sq.v -= 10;
        }
      if (t < pt) {
        c.hop.x = c.hop.v = 0;
        c.shake.x = c.shake.v = 0;
      }
      step(c.hop, 0, dt);
      step(c.shake, 0, dt);
      step(c.sq, 0, dt);

      const pop = clamp((t - m.delay) / 0.6);
      const ps = pop < 1 ? eio(pop) * (1 + Math.sin(pop * Math.PI) * 0.16) : 1;
      const dx = look[0] - m.x;
      const dy = look[1] - m.y;
      step(c.lean, clamp(dx / 300, -1, 1) * 5, dt);

      const vy = c.hop.v;
      const stretch = clamp(-vy / 1800, -0.12, 0.14) + c.sq.x * 0.012;
      const sx =
        ps * fadeOut * (1 - stretch * 0.6) * (1 + Math.sin(T * 2 + ci) * 0.012);
      const sy =
        ps *
        fadeOut *
        (1 + stretch) *
        (1 - er * 0.04) *
        (1 + Math.sin(T * 2 + ci + 1) * 0.012);
      c.root.setAttribute(
        'transform',
        `translate(${m.x} ${m.y + c.hop.x * 0.06}) rotate(${
          m.rot + c.lean.x + c.shake.x * 0.06 + Math.sin(T * 1.1 + ci) * 1.2
        }) scale(${sx.toFixed(4)},${sy.toFixed(4)})`
      );

      const ang = (-m.rot * Math.PI) / 180;
      const rx0 = dx * Math.cos(ang) - dy * Math.sin(ang);
      const ry0 = dx * Math.sin(ang) + dy * Math.cos(ang);
      const dd = Math.hypot(rx0, ry0) || 1;
      step(c.turnX, (rx0 / dd) * 7, dt);
      step(c.turnY, (ry0 / dd) * 5, dt);
      c.face.setAttribute(
        'transform',
        `translate(${c.turnX.x.toFixed(2)} ${c.turnY.x.toFixed(2)})`
      );

      c.eyes.forEach((e, k) => {
        const ex = look[0] - (m.x + e.x);
        const ey = look[1] - (m.y + e.y);
        const rx = ex * Math.cos(ang) - ey * Math.sin(ang);
        const ry = ex * Math.sin(ang) + ey * Math.cos(ang);
        const d = Math.hypot(rx, ry) || 1;
        const reach = e.r * 0.42;
        const tx = (rx / d) * reach * Math.min(1, d / 70);
        const ty = (ry / d) * reach * Math.min(1, d / 70);
        e.vx += (140 * (tx - e.px) - 8.5 * e.vx) * dt;
        e.vy += (140 * (ty - e.py) - 8.5 * e.vy) * dt + c.hop.v * 0.0016;
        e.vx += c.shake.v * 0.0012;
        e.px += e.vx * dt;
        e.py += e.vy * dt;
        const pr = Math.hypot(e.px, e.py);
        if (pr > reach * 1.15) {
          e.px *= (reach * 1.15) / pr;
          e.py *= (reach * 1.15) / pr;
        }
        const pupR = e.r * (0.52 - 0.12 * er + 0.04 * okk);
        e.pupil.setAttribute('cx', e.px.toFixed(2));
        e.pupil.setAttribute('cy', e.py.toFixed(2));
        e.pupil.setAttribute('r', pupR.toFixed(2));

        const ph = (T + ci * 0.83) % 4.6;
        const bl = ph < 0.16 ? Math.sin((ph / 0.16) * Math.PI) : 0;
        const lidH = Math.max(bl, er * 0.3);
        e.lid.setAttribute('height', ((2 * e.r + 4) * lidH).toFixed(2));

        const hj = clamp(jy);
        [e.white, e.pupil, e.lid].forEach((z) =>
          z.setAttribute('opacity', (1 - hj).toFixed(3))
        );
        e.happy.setAttribute('opacity', hj.toFixed(3));

        const big = 1 + er * 0.1;
        e.white.setAttribute('r', String(e.r * big));
        e.clip.setAttribute('r', String(e.r * big + 1.5));
        const side = c.eyes.length === 1 ? 0 : k === 0 ? 1 : -1;
        e.brow.setAttribute('opacity', clamp(er).toFixed(3));
        e.brow.setAttribute(
          'transform',
          `translate(0 ${(-3 * er).toFixed(2)}) rotate(${(side * -18 * er).toFixed(2)})`
        );
      });

      {
        const sw = (T * 0.9 + ci * 0.3) % 1;
        c.sweat.setAttribute(
          'transform',
          `translate(${c.sweatAt[0]} ${(c.sweatAt[1] + sw * 14).toFixed(1)})`
        );
        c.sweat.setAttribute('opacity', (clamp(er) * (1 - sw)).toFixed(3));
        c.blush.setAttribute('opacity', (clamp(jy) * 0.9).toFixed(3));
        const hf = (T * 0.7 + ci * 0.37) % 1;
        c.heart.setAttribute(
          'transform',
          `translate(${(c.heartAt[0] + Math.sin(hf * 6) * 3).toFixed(1)} ${(
            c.heartAt[1] -
            hf * 22
          ).toFixed(1)}) scale(${(0.8 + 0.3 * hf).toFixed(2)})`
        );
        c.heart.setAttribute('opacity', (clamp(jy) * Math.sin(Math.PI * hf)).toFixed(3));
      }

      const [mx, my, mw] = m.mouth;
      const sm =
        lerp(0.25, -0.85, clamp(er)) * (1 - Math.max(okk * 0.7, jy)) +
        Math.max(okk * 0.55, jy);
      const op = clamp(jy);
      const w = mw * (1 + 0.15 * jy - 0.15 * er);
      const cy1 = my + w * 0.85 * sm + op * w * 0.5;
      const cy2 = my + op * w * 0.25;
      c.mouth.setAttribute(
        'd',
        `M${(mx - w).toFixed(1)} ${my} Q${mx} ${cy1.toFixed(1)} ${(mx + w).toFixed(
          1
        )} ${my} Q${mx} ${cy2.toFixed(1)} ${(mx - w).toFixed(1)} ${my}Z`
      );
      c.mouth.setAttribute('fill', `rgba(${INK_RGB},${op.toFixed(3)})`);
      c.tongue.setAttribute('cx', String(mx));
      c.tongue.setAttribute('cy', (my + w * 0.6 * op).toFixed(1));
      c.tongue.setAttribute('opacity', (op * 0.9).toFixed(3));
      c.tongue.setAttribute('rx', (w * 0.45 * op).toFixed(2));
    });

    stars.forEach((g, i) => {
      const s = STARS[i];
      const tw = 0.75 + 0.25 * Math.sin(T * 3 + i * 1.7);
      const b = 1 + jy * (0.6 + 0.4 * Math.sin(T * 9 + i));
      g.setAttribute(
        'transform',
        `translate(${s[0]} ${s[1]}) rotate(${T * 20 + i * 30}) scale(${
          tw * b * fadeOut
        })`
      );
    });

    root.style.opacity = String(seg(t, 0, 0.4) * (1 - seg(t, 17.5, LOOP)));
  };

  if (still !== undefined) {
    for (let k = 0; k <= Math.round(still * 60); k++) draw((k * 1000) / 60);
    return () => {};
  }

  let raf = 0;
  const loop = (now: number) => {
    draw(now);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
