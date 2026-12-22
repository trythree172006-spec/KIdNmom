import React from 'react';
import { Star } from 'lucide-react';
import type { Testimonial } from '@/types/store';

interface TestimonialsSectionProps {
  testimonials: Testimonial[];
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({ testimonials }) => {
  if (testimonials.length === 0) return null;

  return (
    <section className="py-10 sm:py-14 bg-[var(--color-soft)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-xl mx-auto mb-8">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--color-deep-muted)] mb-1">
            Community Love (Sample)
          </p>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold text-[var(--color-deep)]">
            Words from Mothers &amp; Families
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {testimonials.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl bg-[var(--color-card)] border border-[var(--color-border)] p-6 flex flex-col justify-between gap-4 shadow-xs"
            >
              <div>
                <div className="flex items-center gap-1 text-[var(--color-gold)] mb-3" aria-label={`${item.rating} out of 5 stars`}>
                  {Array.from({ length: item.rating }).map((_, idx) => (
                    <Star key={idx} className="w-4 h-4 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-[var(--color-deep)] leading-relaxed">
                  “{item.quote}”
                </p>
              </div>

              <div className="pt-3 border-t border-[var(--color-border)]">
                <p className="text-xs font-semibold text-[var(--color-deep)]">
                  {item.author} · {item.location}
                </p>
                <p className="text-[11px] text-[var(--color-deep-muted)] mt-0.5">
                  Verified Demo Review · {item.productName}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
