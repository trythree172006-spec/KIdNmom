import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TrustBadges } from '@/components/home/TrustBadges';
import { useStore } from '@/context/StoreContext';
import { getSections, STORE_UPDATED_EVENT } from '@/services';
import type { Section } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

const IntroAnimation = lazy(() => import('@/components/intro/IntroAnimation'));
const INTRO_SESSION_KEY = 'knm_intro_seen';

function getSectionCardImage(section: Section): string {
  if (section.image && !section.image.includes('/placeholders/')) {
    return section.image;
  }
  if (section.banner && !section.banner.includes('/placeholders/')) {
    return section.banner;
  }
  const name = section.name.toLowerCase();
  if (name.includes('newborn')) return '/images/sections/newborn.jpg';
  if (name.includes('kid')) return '/images/sections/kids.jpg';
  if (name.includes('maternity')) return '/images/sections/maternity.jpg';
  if (name.includes('ladies')) return '/images/sections/ladies.jpg';
  return section.image || section.banner || '/placeholders/tiles/tile-maternity.svg';
}

export const HomePage: React.FC = () => {
  const { settings } = useStore();
  const [showIntro, setShowIntro] = useState(false);
  const [introChecked, setIntroChecked] = useState(false);
  const [sections, setSections] = useState<Section[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  usePageMeta(
    undefined,
    settings?.seoDescription ||
      settings?.tagline ||
      'Explore newborn baby clothes, maternity wear, kids clothing, and ladies clothing.'
  );

  useEffect(() => {
    if (introChecked || !settings) return;
    setIntroChecked(true);
    if (settings.introEnabled === false) return;
    if (typeof window === 'undefined') return;
    try {
      if (sessionStorage.getItem(INTRO_SESSION_KEY) === '1') return;
    } catch {
      // sessionStorage blocked; still respect reduced-motion
    }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    setShowIntro(true);
  }, [introChecked, settings]);

  const loadSections = useCallback(async () => {
    setLoadError(null);
    try {
      const data = await getSections(false);
      setSections(data);
    } catch (err) {
      setSections([]);
      setLoadError(err instanceof Error ? err.message : 'Unable to load sections right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSections();
    const handleUpdate = () => {
      void loadSections();
    };
    window.addEventListener(STORE_UPDATED_EVENT, handleUpdate);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, handleUpdate);
  }, [loadSections]);

  return (
    <div className="pb-6">
      {showIntro && (
        <Suspense fallback={null}>
          <IntroAnimation onComplete={() => setShowIntro(false)} />
        </Suspense>
      )}

      {/* Sections Grid: 2 per row on mobile, 4 per row on desktop */}
      <section
        aria-label="Shop by section"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-4 sm:pb-8"
      >
        <div className="text-center mb-6 sm:mb-8">
          <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--color-deep-muted)]">
            {settings?.brandName ?? 'Kids N Mom'}
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-semibold text-[var(--color-deep)] mt-1">
            Shop by Section
          </h1>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="aspect-[3/4] rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] animate-pulse"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-[var(--color-accent)] bg-[var(--color-card)] px-6 py-12 text-center space-y-3">
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Unable to load sections
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void loadSections();
              }}
              className="inline-block px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : sections.length === 0 ? (
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] px-6 py-14 text-center space-y-3">
            <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
              Sections coming soon
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
              Browse all available products while we finish arranging our sections.
            </p>
            <Link
              to="/shop"
              className="inline-block px-5 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
            >
              Shop All
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6">
            {sections.map((section) => (
              <Link
                key={section.id}
                to={`/section/${section.slug}`}
                className="group relative block aspect-[3/4] overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-card)] transition hover:border-[var(--color-primary)] hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
              >
                <img
                  src={getSectionCardImage(section)}
                  alt={section.name}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 pt-14 pb-4 px-3 sm:px-5 bg-gradient-to-t from-[var(--color-deep)]/85 via-[var(--color-deep)]/45 to-transparent flex flex-col justify-end">
                  <h2 className="font-display text-lg sm:text-2xl font-semibold text-[var(--color-card)] leading-tight">
                    {section.name}
                  </h2>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold text-[var(--color-card)]/95">
                    <span>Shop now</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* We Care For Our Customers */}
      <TrustBadges />
    </div>
  );
};
