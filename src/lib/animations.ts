import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useEffect, type DependencyList, type RefObject } from 'react';

gsap.registerPlugin(ScrollTrigger);

export const DASHBOARD_EASE = 'power3.out';
export const SPECIMEN_EASE = 'power2.out';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface DashboardAnimationOptions {
  /** Y offset in pixels before settling. Default: 18 */
  yOffset?: number;
  /** Duration for KPI cards. Default: 0.45 */
  kpiDuration?: number;
  /** Duration for section panels. Default: 0.55 */
  panelDuration?: number;
  /** Stagger delay between sibling elements. Default: 0.06 */
  stagger?: number;
}

/**
 * Attaches GSAP + ScrollTrigger entrance choreography for dashboard workspaces.
 * Targets elements annotated with:
 * - `[data-animate="kpi"]` for top summary metric tiles
 * - `[data-animate="panel"]` for charts, action grids, banners, and tables
 * - `[data-animate="row"]` for table rows or feed entries
 */
export function animateDashboardEntrance(
  container: HTMLElement,
  options: DashboardAnimationOptions = {},
): () => void {
  const {
    yOffset = 18,
    kpiDuration = 0.45,
    panelDuration = 0.55,
    stagger = 0.06,
  } = options;

  const kpis = Array.from(container.querySelectorAll<HTMLElement>('[data-animate="kpi"]'));
  const panels = Array.from(container.querySelectorAll<HTMLElement>('[data-animate="panel"]'));
  const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-animate="row"]'));

  if (prefersReducedMotion()) {
    gsap.set([...kpis, ...panels, ...rows], { clearProps: 'all', opacity: 1, y: 0, scale: 1 });
    return () => {};
  }

  const ctx = gsap.context(() => {
    if (kpis.length > 0) {
      gsap.fromTo(
        kpis,
        { opacity: 0, y: yOffset, scale: 0.98 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: kpiDuration,
          stagger,
          ease: DASHBOARD_EASE,
          clearProps: 'transform',
        },
      );
    }

    panels.forEach((panel, index) => {
      gsap.fromTo(
        panel,
        { opacity: 0, y: yOffset + 4 },
        {
          opacity: 1,
          y: 0,
          duration: panelDuration,
          delay: Math.min(index * 0.04, 0.16),
          ease: DASHBOARD_EASE,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: panel,
            start: 'top 92%',
            once: true,
          },
        },
      );
    });

    if (rows.length > 0) {
      gsap.fromTo(
        rows,
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.35,
          stagger: 0.03,
          ease: SPECIMEN_EASE,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: rows[0],
            start: 'top 94%',
            once: true,
          },
        },
      );
    }
  }, container);

  return () => ctx.revert();
}

export interface TemplatePreviewAnimationOptions {
  /** Y offset for template specimen reveal. Default: 20 */
  yOffset?: number;
  /** Initial scale before settling. Default: 0.96 */
  initialScale?: number;
  /** Reveal duration in seconds. Default: 0.6 */
  duration?: number;
}

/**
 * Attaches GSAP ScrollTrigger entrance choreography for print template previews
 * and template selector option cards.
 * Targets:
 * - `[data-animate="template-preview"]` for the physical print specimen stage
 * - `[data-animate="template-option"]` for compatible template cards
 */
export function animateTemplatePreview(
  container: HTMLElement,
  options: TemplatePreviewAnimationOptions = {},
): () => void {
  const { yOffset = 20, initialScale = 0.96, duration = 0.6 } = options;

  const previews = Array.from(
    container.querySelectorAll<HTMLElement>('[data-animate="template-preview"]'),
  );
  const templateOptions = Array.from(
    container.querySelectorAll<HTMLElement>('[data-animate="template-option"]'),
  );

  if (prefersReducedMotion()) {
    gsap.set([...previews, ...templateOptions], {
      clearProps: 'all',
      opacity: 1,
      y: 0,
      scale: 1,
    });
    return () => {};
  }

  const ctx = gsap.context(() => {
    previews.forEach((previewEl) => {
      gsap.fromTo(
        previewEl,
        { opacity: 0, y: yOffset, scale: initialScale },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration,
          ease: DASHBOARD_EASE,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: previewEl,
            start: 'top 90%',
            once: true,
          },
        },
      );
    });

    if (templateOptions.length > 0) {
      gsap.fromTo(
        templateOptions,
        { opacity: 0, x: -12 },
        {
          opacity: 1,
          x: 0,
          duration: 0.42,
          stagger: 0.055,
          ease: SPECIMEN_EASE,
          clearProps: 'transform',
          scrollTrigger: {
            trigger: templateOptions[0],
            start: 'top 92%',
            once: true,
          },
        },
      );
    }
  }, container);

  return () => ctx.revert();
}

/**
 * Triggers a crisp single-shot entrance when a user switches print templates
 * or previews a different QR code in a specimen canvas.
 */
export function animateTemplateSwap(element: HTMLElement | null): void {
  if (!element || prefersReducedMotion()) return;
  gsap.killTweensOf(element);
  gsap.fromTo(
    element,
    { opacity: 0, y: 10, scale: 0.97 },
    {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: 0.34,
      ease: SPECIMEN_EASE,
      clearProps: 'transform',
    },
  );
}

/**
 * React hook for dashboard ScrollTrigger + staggered component entrances.
 */
export function useDashboardEntrance(
  containerRef: RefObject<HTMLElement | null>,
  deps: DependencyList = [],
  options?: DashboardAnimationOptions,
): void {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    return animateDashboardEntrance(el, options);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, ...deps]);
}

/**
 * React hook for template preview and template card ScrollTrigger entrances.
 */
export function useTemplatePreviewEntrance(
  containerRef: RefObject<HTMLElement | null>,
  deps: DependencyList = [],
  options?: TemplatePreviewAnimationOptions,
): void {
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    return animateTemplatePreview(el, options);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, ...deps]);
}
