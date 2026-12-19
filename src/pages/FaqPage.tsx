import React, { useEffect, useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { getFaqs, STORE_UPDATED_EVENT } from '@/services';
import type { FaqItem } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';

/* NOTE: Placeholder FAQ entries are loaded from src/data/pages.ts — final copy comes from the client. */

export const FaqPage: React.FC = () => {
  usePageMeta(
    'Frequently Asked Questions',
    'Answers on sizing, organic fabrics, shipping, COD, returns, and exchanges at Kids N Mom.'
  );

  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [openIds, setOpenIds] = useState<string[]>([]);

  useEffect(() => {
    const load = () => {
      void getFaqs().then((list) => {
        setFaqs(list);
        if (list[0]) setOpenIds((prev) => (prev.length === 0 ? [list[0].id] : prev));
      });
    };
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, []);

  const categories = ['All', ...Array.from(new Set(faqs.map((f) => f.category)))];
  const visibleFaqs =
    selectedCategory === 'All'
      ? faqs
      : faqs.filter((f) => f.category === selectedCategory);

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb items={[{ label: 'Home', to: '/' }, { label: 'FAQ' }]} />
      </div>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
            <HelpCircle className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            Frequently Asked Questions
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
            Sample FAQ entries (placeholder copy to be finalised by the client).
          </p>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[var(--color-primary)] text-[var(--color-card)]'
                  : 'bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)] hover:border-[var(--color-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Accordion List */}
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] divide-y divide-[var(--color-border)]">
          {visibleFaqs.map((item) => {
            const isOpen = openIds.includes(item.id);
            return (
              <div key={item.id} className="p-5">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleItem(item.id)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-primary)] mb-0.5">
                      {item.category}
                    </span>
                    <span className="text-sm sm:text-base font-semibold text-[var(--color-deep)]">
                      {item.question}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-5 h-5 text-[var(--color-deep-muted)] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 text-xs sm:text-sm text-[var(--color-deep-muted)] leading-relaxed">
                    {item.answer}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="text-center pt-2">
          <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
            Still have questions?{' '}
            <Link
              to="/contact"
              className="font-semibold text-[var(--color-deep)] underline underline-offset-4 hover:text-[var(--color-primary)]"
            >
              Contact our support team
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
};
