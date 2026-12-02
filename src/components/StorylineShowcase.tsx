import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowLeft,
  ArrowRight,
  FileCheck2,
  KeyRound,
  Layers,
  Lock,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

gsap.registerPlugin(ScrollTrigger);

interface StoryChapter {
  number: string;
  tag: string;
  title: string;
  summary: string;
  outcome: string;
  accentBar: string;
  borderAccent: string;
  badgeText: string;
  iconBg: string;
  Icon: typeof QrCode;
  specs: readonly string[];
  ctaLabel: string;
  ctaTo: string;
  visualType: 'resolver' | 'activation' | 'print' | 'batch' | 'governance';
}

const CHAPTERS: readonly StoryChapter[] = [
  {
    number: '01',
    tag: 'Chapter 01 · Print Permanence',
    title: 'One permanent /q/[code] URL on every printed sign',
    summary:
      'Physical signs never hardcode volatile destination links. Scanners hit our central HTTP 307 resolver, which reads the verified live destination straight from PostgreSQL with zero browser caching.',
    outcome: 'Update links years later without reprinting signage',
    accentBar: 'bg-[#2E43FF]',
    borderAccent: 'border-[#2E43FF]/40',
    badgeText: 'text-[#A9B2FF]',
    iconBg: 'bg-[#2E43FF] text-white',
    Icon: QrCode,
    specs: ['Shared resolver route', 'HTTP 307 no-store', 'Zero destination caching'],
    ctaLabel: 'Claim a printed code',
    ctaTo: '#claim-code',
    visualType: 'resolver',
  },
  {
    number: '02',
    tag: 'Chapter 02 · Cryptographic Lock',
    title: 'First-save activation locking prevents QR hijacking',
    summary:
      'Every unconfigured QR ships with a separate activation secret stored only as a salted scrypt hash. The rightful owner claims and saves the first destination atomically—locking out tampering.',
    outcome: 'Atomic first claim with zero plaintext secrets stored',
    accentBar: 'bg-[#236B4E]',
    borderAccent: 'border-[#58B58C]/40',
    badgeText: 'text-[#58B58C]',
    iconBg: 'bg-[#236B4E] text-white',
    Icon: KeyRound,
    specs: ['Salted scrypt verification', 'Atomic first-save lock', 'Owner isolation'],
    ctaLabel: 'Test activation flow',
    ctaTo: '#claim-code',
    visualType: 'activation',
  },
  {
    number: '03',
    tag: 'Chapter 03 · Millimeter Print Studio',
    title: 'Six production templates engineered for commercial presses',
    summary:
      'Export exact millimeter vector PDFs, SVG artwork, and high-DPI PNGs with enforced 4-module ISO quiet zones, trim boxes, and registration crop marks across stickers, tents, and posters.',
    outcome: 'Pre-press accuracy on stickers, displays & A6 posters',
    accentBar: 'bg-[#68EF3F]',
    borderAccent: 'border-[#68EF3F]/40',
    badgeText: 'text-[#68EF3F]',
    iconBg: 'bg-[#68EF3F] text-[#0B0B0C]',
    Icon: Printer,
    specs: ['4-module quiet zones', 'Bleed & trim marks', 'High ECC Level H'],
    ctaLabel: 'Open print workspace',
    ctaTo: '/dashboard',
    visualType: 'print',
  },
  {
    number: '04',
    tag: 'Chapter 04 · Batch Studio',
    title: 'Generate N unique dynamic codes and export combined sheets',
    summary:
      'Enter any batch quantity, assign shared campaign defaults or pre-activation secrets, lay out every generated code onto multi-up A4 sheets, and download one combined PDF, ZIP, and CSV.',
    outcome: 'Multi-up A4 imposition & ZIP bundles in one click',
    accentBar: 'bg-[#B35D33]',
    borderAccent: 'border-[#FFB37A]/40',
    badgeText: 'text-[#FFB37A]',
    iconBg: 'bg-[#B35D33] text-white',
    Icon: Layers,
    specs: ['Dynamic batch generator', 'Multi-up A4 imposition', 'CSV inventory manifest'],
    ctaLabel: 'Launch batch generator',
    ctaTo: '/dashboard/generator',
    visualType: 'batch',
  },
  {
    number: '05',
    tag: 'Chapter 05 · Governance & Insights',
    title: 'Super Admin change control with privacy-first scan analytics',
    summary:
      'Customers submit structured destination change requests while Super Admins approve overrides into an immutable audit log. Aggregate daily scan trends track engagement without personal tracking.',
    outcome: 'Complete auditability & aggregate device analytics',
    accentBar: 'bg-[#C81E68]',
    borderAccent: 'border-[#FF77B4]/40',
    badgeText: 'text-[#FF77B4]',
    iconBg: 'bg-[#C81E68] text-white',
    Icon: FileCheck2,
    specs: ['Immutable audit trail', 'Approval request queue', 'Zero-IP scan analytics'],
    ctaLabel: 'Explore analytics',
    ctaTo: '/dashboard/analytics',
    visualType: 'governance',
  },
];

function ChapterVisual({ type }: { type: StoryChapter['visualType'] }) {
  if (type === 'resolver') {
    return (
      <div className="relative rounded-2xl border border-[#2E43FF]/40 bg-[#11152D] p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono font-semibold text-[#A9B2FF]">/q/GR84K2M9</span>
          <span className="font-mono text-[11px] text-[#A9B2FF]/80">HTTP 307 · Live</span>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#2E43FF] text-white">
            <QrCode className="size-6" />
          </div>
          <div className="flex-1 space-y-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.12]">
              <div className="h-full w-4/5 rounded-full bg-[#68EF3F]" />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-white/65">
              <span>Year 1: Review Form</span>
              <span>Year 3: Loyalty Menu</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (type === 'activation') {
    return (
      <div className="relative rounded-2xl border border-[#58B58C]/35 bg-[#0F241B] p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono font-semibold text-[#58B58C]">First-Save Transaction</span>
          <Lock className="size-3.5 text-[#58B58C]" />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-xl border border-white/[0.12] bg-[#0B1712] p-2.5">
            <div className="text-white/50">Secret Proof</div>
            <div className="mt-1 font-mono font-semibold text-[#58B58C]">scrypt(salt, pin)</div>
          </div>
          <div className="rounded-xl border border-white/[0.12] bg-[#0B1712] p-2.5">
            <div className="text-white/50">Post-Save State</div>
            <div className="mt-1 font-mono font-semibold text-white">locked = true</div>
          </div>
        </div>
      </div>
    );
  }

  if (type === 'print') {
    return (
      <div className="relative rounded-2xl border border-[#68EF3F]/35 bg-[#0B1A09] p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono font-semibold text-[#68EF3F]">90 × 120 mm · Bleed 3mm</span>
          <span className="font-mono text-[11px] text-[#68EF3F]/80">PDF / SVG</span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-dashed border-[#68EF3F]/40 bg-[#0D0D10] p-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-white">4-Module Quiet Zone</div>
            <div className="text-[11px] text-white/55">Vector crop marks &amp; contrast guard</div>
          </div>
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#68EF3F] text-[#0B0B0C]">
            <Printer className="size-5" />
          </div>
        </div>
      </div>
    );
  }

  if (type === 'batch') {
    return (
      <div className="relative rounded-2xl border border-[#FFB37A]/35 bg-[#1E140E] p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono font-semibold text-[#FFB37A]">Batch Run · N Codes</span>
          <span className="font-mono text-[11px] text-[#FFB37A]/80">A4 PDF + ZIP</span>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {['01', '02', '03', '04'].map((slot) => (
            <div
              key={slot}
              className="flex flex-col items-center rounded-xl border border-white/[0.12] bg-[#120D09] py-2 text-[10px] font-mono text-[#FFB37A]"
            >
              <QrCode className="size-4 text-[#FFB37A]" />
              <span className="mt-1">#{slot}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative rounded-2xl border border-[#FF77B4]/35 bg-[#230E18] p-4">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-[#FF77B4]">Audit &amp; Daily Scans</span>
        <ShieldCheck className="size-3.5 text-[#FF77B4]" />
      </div>
      <div className="mt-3 flex h-11 items-end gap-1.5">
        {[35, 58, 44, 78, 92, 66, 86, 100].map((h, i) => (
          <div
            key={i}
            className="flex-1 rounded-t bg-[#FF77B4]"
            style={{ height: `${h}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function StorylineShowcase({ isSignedIn }: { isSignedIn: boolean }) {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const mobileRailRef = useRef<HTMLDivElement>(null);
  const [activeChapter, setActiveChapter] = useState(0);
  const reduceMotion = useReducedMotion() ?? false;

  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track || reduceMotion) return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px)', () => {
      const getScrollAmount = () => Math.max(0, track.scrollWidth - window.innerWidth + 112);

      const tween = gsap.to(track, {
        x: () => -getScrollAmount(),
        ease: 'none',
        scrollTrigger: {
          trigger: section,
          start: 'top 72px',
          end: () => `+=${Math.max(900, getScrollAmount() * 1.15)}`,
          pin: true,
          scrub: 0.9,
          invalidateOnRefresh: true,
          anticipatePin: 1,
          onUpdate: (self) => {
            if (progressBarRef.current) {
              progressBarRef.current.style.transform = `scaleX(${self.progress})`;
            }
            const idx = Math.min(
              CHAPTERS.length - 1,
              Math.floor(self.progress * CHAPTERS.length),
            );
            setActiveChapter(idx);
          },
        },
      });

      return () => {
        tween.scrollTrigger?.kill();
        tween.kill();
      };
    });

    return () => mm.revert();
  }, [reduceMotion]);

  const scrollMobileChapter = (dir: -1 | 1) => {
    const next = Math.min(CHAPTERS.length - 1, Math.max(0, activeChapter + dir));
    setActiveChapter(next);
    const rail = mobileRailRef.current;
    if (!rail) return;
    const card = rail.children[next] as HTMLElement | undefined;
    card?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', inline: 'start', block: 'nearest' });
  };

  return (
    <section
      id="lifecycle"
      ref={sectionRef}
      className="scroll-mt-20 relative overflow-hidden border-t border-white/[0.12] bg-black text-white"
    >

      {/* Storyline Header Bar */}
      <div
        id="print-standards"
        className="scroll-mt-20 folio-frame relative z-10 mx-auto max-w-7xl pt-12 pb-6 lg:pt-10 lg:pb-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#68EF3F] uppercase">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>Interactive Architecture Storyline</span>
            </div>
            <h2
              className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              From physical press sheet to live dynamic routing
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right font-mono text-xs text-white/45 tabular-nums">
              <span className="font-semibold text-white">
                {String(activeChapter + 1).padStart(2, '0')}
              </span>
              <span> / {String(CHAPTERS.length).padStart(2, '0')}</span>
            </div>

            {/* Mobile/Tablet horizontal step controls */}
            <div className="flex items-center gap-1.5 lg:hidden">
              <button
                type="button"
                onClick={() => scrollMobileChapter(-1)}
                disabled={activeChapter === 0}
                aria-label="Previous chapter"
                className="grid size-9 place-items-center rounded-xl border border-white/[0.14] bg-[#0D0D10] text-white disabled:opacity-40"
              >
                <ArrowLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollMobileChapter(1)}
                disabled={activeChapter === CHAPTERS.length - 1}
                aria-label="Next chapter"
                className="grid size-9 place-items-center rounded-xl border border-white/[0.14] bg-[#0D0D10] text-white disabled:opacity-40"
              >
                <ArrowRight className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Continuous horizontal scroll progress bar */}
        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-white/[0.12]">
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-[#68EF3F] transition-transform duration-150 lg:transition-none"
            style={{
              transform: `scaleX(${(activeChapter + 1) / CHAPTERS.length})`,
            }}
          />
        </div>
      </div>

      {/* Desktop GSAP Pinned Horizontal Track */}
      <div className="relative z-10 hidden pb-12 lg:block">
        <div ref={trackRef} className="folio-frame flex w-max items-stretch gap-7 pr-28">
          {CHAPTERS.map((chapter) => {
            const Icon = chapter.Icon;
            const targetHref =
              !isSignedIn && chapter.ctaTo.startsWith('/dashboard') ? '/login' : chapter.ctaTo;

            return (
              <article
                key={chapter.number}
                className="flex w-[470px] shrink-0 flex-col justify-between rounded-3xl border border-white/[0.14] bg-[#0D0D10] p-7 text-white"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className={`font-mono text-xs font-semibold ${chapter.badgeText}`}>
                      {chapter.tag}
                    </span>
                    <div className={`grid size-9 place-items-center rounded-xl ${chapter.iconBg}`}>
                      <Icon className="size-4" aria-hidden="true" />
                    </div>
                  </div>

                  <div className={`mt-4 h-1 w-16 rounded-full ${chapter.accentBar}`} />

                  <h3 className="mt-4 text-xl font-bold tracking-tight text-white">
                    {chapter.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-white/60">{chapter.summary}</p>
                </div>

                <div className="mt-6 space-y-4">
                  <ChapterVisual type={chapter.visualType} />

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/45">
                    {chapter.specs.map((spec, idx) => (
                      <span key={spec} className="inline-flex items-center gap-2">
                        {idx > 0 && <span aria-hidden="true">·</span>}
                        <span>{spec}</span>
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t border-white/[0.12] pt-4">
                    <span className="text-xs font-medium text-white/75">{chapter.outcome}</span>
                    {targetHref.startsWith('#') ? (
                      <a
                        href={targetHref}
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${chapter.badgeText} hover:underline whitespace-nowrap shrink-0`}
                      >
                        <span>{chapter.ctaLabel}</span>
                        <ArrowRight className="size-3.5" />
                      </a>
                    ) : (
                      <Link
                        to={targetHref}
                        className={`inline-flex items-center gap-1 text-xs font-semibold ${chapter.badgeText} hover:underline whitespace-nowrap shrink-0`}
                      >
                        <span>{chapter.ctaLabel}</span>
                        <ArrowRight className="size-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Mobile / Reduced Motion Horizontal Snap Carousel */}
      <div
        ref={mobileRailRef}
        className="folio-frame relative z-10 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-12 lg:hidden"
      >
        {CHAPTERS.map((chapter, idx) => {
          const Icon = chapter.Icon;
          const targetHref =
            !isSignedIn && chapter.ctaTo.startsWith('/dashboard') ? '/login' : chapter.ctaTo;

          return (
            <m.article
              key={chapter.number}
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, delay: idx * 0.05 }}
              onClick={() => setActiveChapter(idx)}
              className="flex w-[86vw] max-w-[400px] shrink-0 snap-start flex-col justify-between rounded-3xl border border-white/[0.14] bg-[#0D0D10] p-5 text-white"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`font-mono text-xs font-semibold ${chapter.badgeText}`}>
                    {chapter.tag}
                  </span>
                  <div className={`grid size-8 place-items-center rounded-xl ${chapter.iconBg}`}>
                    <Icon className="size-4" aria-hidden="true" />
                  </div>
                </div>
                <h3 className="mt-3 text-lg font-bold text-white">{chapter.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-white/60">{chapter.summary}</p>
              </div>

              <div className="mt-4 space-y-3">
                <ChapterVisual type={chapter.visualType} />
                <div className="flex items-center justify-between border-t border-white/[0.12] pt-3">
                  <span className="text-[11px] font-medium text-white/70">{chapter.outcome}</span>
                  {targetHref.startsWith('#') ? (
                    <a
                      href={targetHref}
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${chapter.badgeText} whitespace-nowrap`}
                    >
                      <span>{chapter.ctaLabel}</span>
                      <ArrowRight className="size-3.5" />
                    </a>
                  ) : (
                    <Link
                      to={targetHref}
                      className={`inline-flex items-center gap-1 text-xs font-semibold ${chapter.badgeText} whitespace-nowrap`}
                    >
                      <span>{chapter.ctaLabel}</span>
                      <ArrowRight className="size-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            </m.article>
          );
        })}
      </div>
    </section>
  );
}
