import React from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageMeta } from '@/utils/usePageMeta';

export const NotFoundPage: React.FC<{ message?: string }> = ({ message }) => {
  usePageMeta('404 Not Found', 'The requested page could not be found on Kids N Mom.');
  return (
    <section className="py-16 sm:py-24 px-4 sm:px-6">
      <div className="max-w-lg mx-auto bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 sm:p-12 text-center shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--color-deep-muted)] mb-2">
          404 · Not Found
        </p>
        <h1 className="font-display italic text-4xl sm:text-5xl font-semibold text-[var(--color-deep)] mb-3">
          We couldn’t find that page
        </h1>
        <p className="text-sm text-[var(--color-deep-muted)] leading-relaxed mb-7">
          {message ??
            'The product or page you are looking for may have moved or been discontinued.'}
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </Link>
          <Link
            to="/shop"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full border border-[var(--color-deep)] text-[var(--color-deep)] text-sm font-semibold hover:bg-[var(--color-bg)] transition"
          >
            <Search className="w-4 h-4" />
            <span>Browse Shop</span>
          </Link>
        </div>
      </div>
    </section>
  );
};
