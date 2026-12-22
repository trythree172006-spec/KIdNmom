import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { HeroBanner } from '@/types/store';

interface HeroSliderProps {
  banners: HeroBanner[];
}

export const HeroSlider: React.FC<HeroSliderProps> = ({ banners }) => {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % banners.length);
    }, 5500);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  if (banners.length === 0) return null;

  const active = banners[activeIndex % banners.length];

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + banners.length) % banners.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % banners.length);
  };

  return (
    <section aria-label="Featured promotions" className="relative w-full overflow-hidden bg-[var(--color-soft)]">
      <div className="relative min-h-[360px] sm:min-h-[460px] lg:min-h-[540px] w-full flex items-center">
        <img
          src={active.image}
          alt={active.heading}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />

        {/* Soft pastel gradient for clean navy text legibility */}
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-soft)]/94 via-[var(--color-soft)]/78 to-transparent sm:from-[var(--color-soft)]/92 sm:via-[var(--color-soft)]/65 sm:to-transparent" />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 py-12 sm:py-16">
          <div className="max-w-xl space-y-3 sm:space-y-4">
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-deep-muted)]">
              {active.eyebrow}
            </p>
            <h1 className="font-display italic text-3xl sm:text-5xl lg:text-6xl font-semibold text-[var(--color-deep)] leading-[1.08]">
              {active.heading}
            </h1>
            <p className="text-xs sm:text-base font-medium text-[var(--color-deep)] leading-relaxed">
              {active.offerText}
            </p>
            <div className="pt-2">
              <Link
                to={active.ctaLink}
                className="inline-flex items-center justify-center px-7 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm sm:text-base font-bold tracking-wide hover:bg-[var(--color-primary-hover)] shadow-sm transition"
              >
                {active.ctaText}
              </Link>
            </div>
          </div>
        </div>

        {/* Navigation Arrows */}
        {banners.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous slide"
              className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[var(--color-card)]/90 border border-[var(--color-border)] items-center justify-center text-[var(--color-deep)] hover:bg-[var(--color-primary)] hover:text-[var(--color-card)] transition cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next slide"
              className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[var(--color-card)]/90 border border-[var(--color-border)] items-center justify-center text-[var(--color-deep)] hover:bg-[var(--color-primary)] hover:text-[var(--color-card)] transition cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Dots */}
        {banners.length > 1 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
            {banners.map((banner, idx) => {
              const isCurrent = idx === activeIndex % banners.length;
              return (
                <button
                  key={banner.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? 'w-7 bg-[var(--color-primary)]'
                      : 'w-2.5 bg-[var(--color-card)] border border-[var(--color-deep)]/30 hover:bg-[var(--color-primary)]/60'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
