import React, { useEffect, useState } from 'react';
import { ArrowRight, Heart, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { useStore } from '@/context/StoreContext';
import { getHomeContent, getPolicyPage, STORE_UPDATED_EVENT } from '@/services';
import type { HomeContent, PolicyPage } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

/* NOTE: Placeholder brand & policy copy comes from src/data/pages.ts. Final copy comes from the client. */

export const AboutPage: React.FC = () => {
  usePageMeta(
    'About Us',
    'Learn about Kids N Mom — gentle organic fabrics for little ones and thoughtful maternity wear.'
  );

  const { settings } = useStore();
  const [pageData, setPageData] = useState<PolicyPage | null>(null);
  const [homeContent, setHomeContent] = useState<HomeContent | null>(null);

  useEffect(() => {
    const load = () => {
      void Promise.all([getPolicyPage('about'), getHomeContent()]).then(([p, h]) => {
        setPageData(p);
        setHomeContent(h);
      });
    };
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, []);

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'About Us' }]} />
      </div>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 sm:p-10 text-center space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-xs font-semibold text-[var(--color-deep)]">
            <Sparkles className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            Placeholder Brand Story (Client copy replaces before launch)
          </span>
          <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[var(--color-deep)]">
            {homeContent?.brandIntroHeading ?? pageData?.title ?? 'About Us'}
          </h1>
          <p className="text-sm sm:text-base text-[var(--color-deep-muted)] leading-relaxed max-w-2xl mx-auto">
            {homeContent?.brandIntroText ?? settings?.description}
          </p>
        </div>

        <div className="space-y-4">
          {(pageData?.sections ?? []).map((sec) => (
            <article
              key={sec.heading}
              className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 space-y-2"
            >
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                {sec.heading}
              </h2>
              <p className="text-sm text-[var(--color-deep-muted)] leading-relaxed">{sec.body}</p>
            </article>
          ))}
        </div>

        <div className="bg-[var(--color-primary-soft)] rounded-2xl border border-[var(--color-primary)] p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Heart className="w-6 h-6 text-[var(--color-primary)] shrink-0" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--color-deep)]">
                Explore Our Collections
              </h2>
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
                Breathable organic cotton, nursing-friendly silhouettes, and Mom &amp; Me sets.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs sm:text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
            >
              <span>Shop All</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/contact"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-xs sm:text-sm font-semibold hover:bg-[var(--color-card)] transition"
            >
              <span>Contact Us</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
