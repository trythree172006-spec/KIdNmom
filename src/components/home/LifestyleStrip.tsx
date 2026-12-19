import React from 'react';
import { Link } from 'react-router-dom';

interface LifestyleStripProps {
  image: string;
  heading: string;
  subtext: string;
}

export const LifestyleStrip: React.FC<LifestyleStripProps> = ({
  image,
  heading,
  subtext,
}) => {
  return (
    <section className="py-4 sm:py-6">
      <div className="relative w-full min-h-[260px] sm:min-h-[340px] flex items-center overflow-hidden bg-[var(--color-card)] border-y border-[var(--color-border)]">
        <img
          src={image}
          alt={heading}
          loading="lazy"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-[var(--color-card)]/65 sm:bg-gradient-to-r sm:from-[var(--color-card)]/90 sm:via-[var(--color-card)]/65 sm:to-transparent" />
        <div className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 lg:px-12 py-10">
          <div className="max-w-lg space-y-3">
            <h2 className="font-display italic text-2xl sm:text-4xl font-semibold text-[var(--color-deep)] leading-tight">
              {heading}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
              {subtext}
            </p>
            <div className="pt-1">
              <Link
                to="/shop"
                className="inline-flex items-center px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
              >
                Explore All Fabrics
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
