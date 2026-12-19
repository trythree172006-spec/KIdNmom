import React from 'react';
import { Link, useLocation } from 'react-router-dom';

interface StepPlaceholderPageProps {
  title: string;
  stepLabel: string;
  description: string;
}

export const StepPlaceholderPage: React.FC<StepPlaceholderPageProps> = ({
  title,
  stepLabel,
  description,
}) => {
  const location = useLocation();

  return (
    <section className="py-16 px-4 sm:px-6">
      <div className="max-w-lg mx-auto bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center shadow-xs">
        <span className="inline-block px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-deep)] text-xs font-semibold uppercase tracking-wider mb-3">
          {stepLabel}
        </span>
        <h1 className="font-display text-3xl font-semibold text-[var(--color-deep)] mb-2">
          {title}
        </h1>
        <p className="text-sm text-[var(--color-deep-muted)] leading-relaxed mb-4">
          {description}
        </p>
        <p className="text-xs text-[var(--color-deep-muted)] mb-6">
          Current route:{' '}
          <code className="px-2 py-0.5 rounded bg-[var(--color-bg)] text-[var(--color-deep)]">
            {location.pathname}
            {location.search}
          </code>
        </p>
        <Link
          to="/"
          className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition"
        >
          Back to Home
        </Link>
      </div>
    </section>
  );
};
