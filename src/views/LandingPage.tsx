'use client';

import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { ArrowRight, Link2, QrCode, Share2, Star } from 'lucide-react';
import {
  AnimatePresence,
  LazyMotion,
  domAnimation,
  m,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { FolioFooter } from '../components/FolioFooter.tsx';
import { FolioHero, FolioNavbar } from '../components/FolioHero.tsx';
import { QrScannerLottie } from '../components/QrScannerLottie.tsx';
import { StorylineShowcase } from '../components/StorylineShowcase.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { animateTemplateSwap, useTemplatePreviewEntrance } from '../lib/animations.ts';
import type { QrCategory } from '../lib/validation/qr.ts';

gsap.registerPlugin(ScrollTrigger);

interface SpecimenSpec {
  category: QrCategory;
  indexLabel: string;
  label: string;
  title: string;
  subtitle: string;
  description: string;
  cta: string;
  dimensions: string;
  sampleCode: string;
  accentCard: string;
  accentRing: string;
  accentText: string;
  accentIconBg: string;
  accentHex: string;
  Icon: typeof Star;
}

const SPECIMENS: SpecimenSpec[] = [
  {
    category: 'google_review',
    indexLabel: '01 · Google Reviews',
    label: 'Google Reviews',
    title: 'Review us on Google',
    subtitle: 'Share your experience with our team',
    description:
      'Direct customers straight to your verified Google Review link on table tents, checkout stickers, and receipt inserts with host-validated HTTPS links.',
    cta: 'Scan to leave a review',
    dimensions: '80 × 80 mm · Square Sticker',
    sampleCode: 'GR84K2M9',
    accentCard: 'border-[#FFB37A]/50 bg-[#1B130E]',
    accentRing: 'ring-1 ring-[#FFB37A]/35',
    accentText: 'text-[#FFB37A]',
    accentIconBg: 'bg-[#B35D33] text-white',
    accentHex: '#FFB37A',
    Icon: Star,
  },
  {
    category: 'social_media',
    indexLabel: '02 · Social Media',
    label: 'Social Media',
    title: 'Follow us online',
    subtitle: 'Instagram · YouTube · LinkedIn · WhatsApp',
    description:
      'Point each dynamic code to one verified social channel across Instagram, Facebook, YouTube, LinkedIn, WhatsApp, TikTok, X, or custom social profiles.',
    cta: 'Scan to open profile',
    dimensions: '90 × 120 mm · Counter Display',
    sampleCode: 'SM39P7V2',
    accentCard: 'border-[#A9B2FF]/50 bg-[#101324]',
    accentRing: 'ring-1 ring-[#A9B2FF]/35',
    accentText: 'text-[#A9B2FF]',
    accentIconBg: 'bg-[#2E43FF] text-white',
    accentHex: '#2E43FF',
    Icon: Share2,
  },
  {
    category: 'custom_url',
    indexLabel: '03 · Custom URL',
    label: 'Custom URL',
    title: 'Scan to view',
    subtitle: 'Digital menus, bookings & product catalogues',
    description:
      'Route scanners to digital restaurant menus, online booking pages, product catalogues, event portals, or hosted PDF menus over validated HTTPS.',
    cta: 'Open destination link',
    dimensions: '105 × 148 mm · A6 Poster',
    sampleCode: 'CU51N8X4',
    accentCard: 'border-[#68EF3F]/55 bg-[#0B1A09]',
    accentRing: 'ring-1 ring-[#68EF3F]/35',
    accentText: 'text-[#68EF3F]',
    accentIconBg: 'bg-[#68EF3F] text-[#0B0B0C]',
    accentHex: '#68EF3F',
    Icon: Link2,
  },
];

export function LandingPage() {
  const { profile } = useAuth();
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] = useState<QrCategory>('google_review');
  const [specimenDataUrl, setSpecimenDataUrl] = useState<string>('');
  const [lookupCode, setLookupCode] = useState('');
  const categoriesRef = useRef<HTMLElement>(null);
  const specimenCardRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion() ?? false;

  useTemplatePreviewEntrance(categoriesRef, []);

  const { scrollYProgress } = useScroll();
  const progressScale = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  // Lenis smooth scroll synced cleanly with GSAP ScrollTrigger
  useEffect(() => {
    if (reduceMotion) return;

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
    });

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const handleAnchorClick = (e: globalThis.MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (!target) return;
      const hash = target.getAttribute('href');
      if (!hash || hash === '#') return;
      const dest = document.querySelector(hash);
      if (dest instanceof HTMLElement) {
        e.preventDefault();
        lenis.scrollTo(dest, { offset: -76, duration: 1.05 });
      }
    };

    document.addEventListener('click', handleAnchorClick);

    return () => {
      document.removeEventListener('click', handleAnchorClick);
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [reduceMotion]);

  const activeSpecimen =
    SPECIMENS.find((s) => s.category === selectedCategory) ?? SPECIMENS[0];

  useEffect(() => {
    const origin = window.location.origin;
    const url = `${origin}/q/${activeSpecimen.sampleCode}`;
    QRCode.toDataURL(url, {
      width: 280,
      margin: 4,
      errorCorrectionLevel: 'H',
      color: { dark: '#0B0B0C', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        setSpecimenDataUrl(dataUrl);
        animateTemplateSwap(specimenCardRef.current);
      })
      .catch(() => setSpecimenDataUrl(''));
  }, [activeSpecimen.sampleCode]);

  const handleLookupSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = lookupCode.trim().toUpperCase();
    if (!clean) return;
    router.push(`/activate/${encodeURIComponent(clean)}`);
  };

  const isSignedIn = Boolean(profile);
  const workspacePath = profile?.role === 'admin' ? '/admin' : '/dashboard';

  return (
    <LazyMotion features={domAnimation}>
      <div className="folio-root min-h-screen flex flex-col bg-black text-white antialiased">
        {/* Global Top Scroll Progress Ribbon */}
        <m.div
          aria-hidden="true"
          style={{ scaleX: reduceMotion ? 0 : progressScale }}
          className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2.5px] origin-left bg-[#68EF3F]"
        />

        <FolioNavbar isSignedIn={isSignedIn} workspacePath={workspacePath} />

        <main className="flex-1">
          <FolioHero isSignedIn={isSignedIn} workspacePath={workspacePath} />

          {/* Interactive Three Categories + Synchronized Print Specimen */}
          <section
            id="categories"
            ref={categoriesRef}
            className="scroll-mt-20 border-t border-white/[0.12] bg-[#070709] py-16 lg:py-24"
          >
            <div className="folio-frame max-w-7xl mx-auto">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
                <m.div
                  initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.55 }}
                  className="lg:col-span-7"
                >
                  <div className="max-w-2xl">
                    <div className="text-xs font-semibold tracking-[0.14em] text-[#68EF3F] uppercase">
                      Shared Engine · Distinct Outcomes
                    </div>
                    <h2
                      className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-white"
                      style={{ textWrap: 'balance' }}
                    >
                      One shared QR engine across three business categories
                    </h2>
                    <p className="text-sm sm:text-base text-white/60 mt-2.5 leading-relaxed">
                      Select any category below to inspect its print dimensions and live specimen layout. All three types share the same permanent resolver and millimeter print pipeline.
                    </p>
                  </div>

                  <div className="mt-8 grid grid-cols-1 gap-4">
                    {SPECIMENS.map((spec, index) => {
                      const active = selectedCategory === spec.category;
                      const Icon = spec.Icon;
                      return (
                        <m.button
                          key={spec.category}
                          type="button"
                          onClick={() => setSelectedCategory(spec.category)}
                          initial={reduceMotion ? false : { opacity: 0, x: -16 }}
                          whileInView={{ opacity: 1, x: 0 }}
                          viewport={{ once: true, amount: 0.2 }}
                          transition={{ duration: 0.4, delay: index * 0.08 }}
                          whileHover={reduceMotion ? undefined : { x: 4 }}
                          className={`w-full text-left border rounded-3xl p-5 transition-all cursor-pointer ${
                            active
                              ? `${spec.accentCard} ${spec.accentRing}`
                              : 'border-white/[0.12] bg-[#0D0D10] hover:border-white/25 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <div className={`text-xs font-mono font-semibold ${spec.accentText}`}>
                                {spec.indexLabel}
                              </div>
                              <h3 className="text-base font-semibold text-white mt-1.5">
                                {spec.label} QR Codes
                              </h3>
                              <p className="text-sm text-white/60 mt-1.5 leading-relaxed">
                                {spec.description}
                              </p>
                            </div>
                            <span
                              className={`grid size-9 shrink-0 place-items-center rounded-xl transition-colors ${
                                active ? spec.accentIconBg : 'bg-white/[0.06] border border-white/[0.12] text-white/60'
                              }`}
                            >
                              <Icon className="size-4" aria-hidden="true" />
                            </span>
                          </div>
                        </m.button>
                      );
                    })}
                  </div>
                </m.div>

                {/* Animated Interactive Print Specimen Panel */}
                <div
                  data-animate="template-preview"
                  className="lg:col-span-5 bg-[#0D0D10] border border-white/[0.12] rounded-3xl p-6 flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/[0.12]">
                    <span className="text-xs font-semibold text-white">
                      Live Print Template Preview
                    </span>
                    <span className="text-xs font-mono text-white/50 tabular-nums">
                      {activeSpecimen.dimensions}
                    </span>
                  </div>

                  <div ref={specimenCardRef} className="my-6 flex flex-col items-center">
                    <AnimatePresence mode="wait">
                      <m.div
                        key={activeSpecimen.category}
                        initial={reduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={reduceMotion ? undefined : { opacity: 0, scale: 0.96, y: -8 }}
                        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                        className="bg-[#141418] border border-white/[0.14] rounded-2xl p-6 w-full max-w-[285px] flex flex-col items-center text-center"
                      >
                        <div className={`text-[11px] font-mono font-semibold ${activeSpecimen.accentText}`}>
                          {activeSpecimen.indexLabel}
                        </div>
                        <div className="text-sm font-bold text-white mt-1">{activeSpecimen.title}</div>
                        <div className="text-xs text-white/55 mt-1">{activeSpecimen.subtitle}</div>
                        <div className="relative mt-4 bg-white border border-white/20 p-2.5 rounded-xl overflow-hidden">
                          {specimenDataUrl ? (
                            <img
                              src={specimenDataUrl}
                              alt={`Specimen QR encoding /q/${activeSpecimen.sampleCode}`}
                              referrerPolicy="no-referrer"
                              className="w-36 h-36 block"
                            />
                          ) : (
                            <div className="w-36 h-36 bg-white/90 flex items-center justify-center">
                              <QrCode className="w-10 h-10 text-black/40" />
                            </div>
                          )}
                          <QrScannerLottie
                            mode="overlay"
                            accentColor={activeSpecimen.accentHex}
                          />
                        </div>
                        <div className={`mt-3 text-xs font-semibold ${activeSpecimen.accentText}`}>
                          {activeSpecimen.cta}
                        </div>
                        <div className="mt-2 text-[11px] font-mono text-white/45 tabular-nums">
                          /q/{activeSpecimen.sampleCode}
                        </div>
                      </m.div>
                    </AnimatePresence>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 bg-white/[0.08] border border-white/[0.1] p-1 rounded-xl">
                    {SPECIMENS.map((spec) => (
                      <button
                        key={spec.category}
                        type="button"
                        onClick={() => setSelectedCategory(spec.category)}
                        className={`px-2 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap truncate ${
                          selectedCategory === spec.category
                            ? 'bg-white text-[#0B0B0C]'
                            : 'text-white/60 hover:text-white'
                        }`}
                      >
                        {spec.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* GSAP ScrollTrigger Horizontal Storyline Showcase */}
          <StorylineShowcase isSignedIn={isSignedIn} />

          {/* Quick Claim / Activate Code */}
          <section
            id="claim-code"
            className="scroll-mt-20 border-t border-white/[0.12] bg-black py-16 lg:py-20"
          >
            <m.div
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.5 }}
              className="folio-frame max-w-3xl mx-auto text-center"
            >
              <QrScannerLottie
                mode="emblem"
                accentColor="#68EF3F"
                className="mx-auto mb-5 size-16"
              />
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#68EF3F] uppercase">
                First-Time Package Claim
              </div>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-white">
                Have an unconfigured QR code?
              </h2>
              <p className="text-sm sm:text-base text-white/60 mt-2">
                Enter the public code printed below your QR square to open its protected activation page and lock your destination.
              </p>
              <form
                onSubmit={handleLookupSubmit}
                className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 max-w-md mx-auto"
              >
                <input
                  type="text"
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                  placeholder="e.g. A8F2K9M4"
                  aria-label="Public QR code"
                  className="flex-1 px-4 py-3 text-sm font-mono uppercase border border-white/[0.16] bg-[#0D0D10] rounded-xl text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-[#68EF3F] focus:border-[#68EF3F]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#0B0B0C] bg-[#68EF3F] hover:bg-[#56DC2E] rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Open Setup</span>
                  <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </form>
            </m.div>
          </section>
        </main>

        <FolioFooter isSignedIn={isSignedIn} workspacePath={workspacePath} />
      </div>
    </LazyMotion>
  );
}
