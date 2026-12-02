import { useEffect, useLayoutEffect, useRef } from 'react';
import { CREW } from '../../lib/oglet/cast';
import { DESCRIPTION, getShowcaseCopy, type AuthShowcaseMode } from '../../lib/oglet/content';
import { run, type LiveShowcaseState } from '../../lib/oglet/engine';
import { fontsReady } from '../../lib/oglet/fonts';
import { STILL_AT } from '../../lib/oglet/timeline';
import { Character, Stars } from './Crew';
import s from './oglet.module.css';

const BACK = CREW.filter((m) => m.layer === 'back');
const FRONT = CREW.filter((m) => m.layer === 'front');

const STAGE_W = 500;
const STAGE_H = 940;

interface OgletPhoneShowcaseProps {
  mode: AuthShowcaseMode;
  liveState: LiveShowcaseState | null;
}

export function OgletPhoneShowcase({ mode, liveState }: OgletPhoneShowcaseProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef<LiveShowcaseState | null>(liveState);
  const copy = getShowcaseCopy(mode);

  useEffect(() => {
    liveRef.current = liveState;
  }, [liveState]);

  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const st = stageRef.current;
    if (!vp || !st) return;

    const fit = () => {
      const rect = vp.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const scale = Math.min(rect.width / STAGE_W, rect.height / STAGE_H);
      st.style.setProperty('--scale', String(scale));
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(vp);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);

  useLayoutEffect(() => {
    const el = phoneRef.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let alive = true;
    let stop = () => {};
    void fontsReady().then(() => {
      if (alive) {
        stop = run(el, mode, still ? STILL_AT : undefined, () => liveRef.current);
      }
    });
    return () => {
      alive = false;
      stop();
    };
  }, [mode]);

  return (
    <div ref={viewportRef} className={s.stageViewport}>
      <div
        ref={stageRef}
        className={s.stage}
        data-mode={mode}
        role="img"
        aria-label={DESCRIPTION}
      >
        <div ref={phoneRef} className={s.phone}>
          <svg className={s.layer}>
            <Stars />
            {BACK.map((m) => (
              <Character key={m.id} member={m} />
            ))}
          </svg>

          <div className={s.time}>{copy.time}</div>
          <div className={s.island} />
          <div className={s.status}>
            <svg width="18" height="11" fill="currentColor">
              <rect x="0" y="7" width="3" height="4" rx="1" />
              <rect x="5" y="5" width="3" height="6" rx="1" />
              <rect x="10" y="2.5" width="3" height="8.5" rx="1" />
              <rect x="15" y="0" width="3" height="11" rx="1" />
            </svg>
            <svg width="26" height="12">
              <rect
                x=".5"
                y=".5"
                width="22"
                height="11"
                rx="3.5"
                fill="none"
                stroke="currentColor"
                opacity=".4"
              />
              <rect x="2.5" y="2.5" width="16" height="7" rx="2" fill="currentColor" />
            </svg>
          </div>

          <div className={s.title} data-part="title">
            {copy.title}
          </div>
          <div className={s.subtitle} data-part="subtitle">
            {copy.subtitle}
          </div>

          {mode === 'signup' && (
            <>
              <div className={`${s.label} ${s.nameLabel}`}>{copy.nameLabel}</div>
              <div
                className={`${s.field} ${s.name}`}
                data-part="field"
                data-field-kind="name"
              >
                <span className={s.placeholder} data-part="placeholder">
                  {copy.namePlaceholder}
                </span>
                <span data-part="value" />
                <span className={s.caret} data-part="caret" />
              </div>
            </>
          )}

          <div className={`${s.label} ${s.emailLabel}`}>{copy.emailLabel}</div>
          <div
            className={`${s.field} ${s.email}`}
            data-part="field"
            data-field-kind="email"
          >
            <span className={s.placeholder} data-part="placeholder">
              {copy.emailPlaceholder}
            </span>
            <span data-part="value" />
            <span className={s.caret} data-part="caret" />
            <span className={s.check} data-part="check">
              {copy.check}
            </span>
          </div>
          <div className={s.error} data-part="error">
            {copy.error}
          </div>

          <div className={`${s.label} ${s.passwordLabel}`}>{copy.passwordLabel}</div>
          <div
            className={`${s.field} ${s.password}`}
            data-part="field"
            data-field-kind="password"
          >
            <span className={s.placeholder} data-part="placeholder">
              {copy.passwordPlaceholder}
            </span>
            <span className={s.dots} data-part="value" />
            <span className={s.caret} data-part="caret" />
          </div>
          <div className={s.meter}>
            <div className={s.strength} data-part="strength" />
          </div>

          <div className={s.button} data-part="button">
            <span data-part="button-label">{copy.button}</span>
            <svg className={s.spinner} data-part="spinner" viewBox="0 0 20 20">
              <circle className={s.spinnerTrack} cx="10" cy="10" r="8" />
              <path className={s.spinnerArc} d="M10 2a8 8 0 0 1 8 8" />
            </svg>
          </div>
          <div className={s.member}>
            {copy.member} <b>{copy.switchLabel}</b>
          </div>

          <svg className={`${s.layer} ${s.front}`}>
            {FRONT.map((m) => (
              <Character key={m.id} member={m} />
            ))}
          </svg>
          <div className={s.tap} data-part="tap" />
        </div>
      </div>
    </div>
  );
}
