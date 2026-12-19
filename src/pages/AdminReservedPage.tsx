import React from 'react';
import { Link } from 'react-router-dom';

export const AdminReservedPage: React.FC = () => {
  return (
    <main className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 text-center shadow-sm">
        <span className="inline-block px-3 py-1 rounded-full text-xs font-medium tracking-wide uppercase bg-[var(--color-bg)] text-[var(--color-deep-muted)] mb-4">
          Reserved Route
        </span>
        <h1 className="font-display text-3xl font-semibold text-[var(--color-deep)] mb-3">
          Admin Dashboard
        </h1>
        <p className="text-sm text-[var(--color-deep-muted)] leading-relaxed mb-6">
          This route (<code className="px-1.5 py-0.5 rounded bg-[var(--color-bg)]">/admin</code>) is
          reserved for Phase 2. It shares the same types and mutable service layer as the
          storefront.
        </p>
        <Link
          to="/"
          className="inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-semibold hover:bg-[var(--color-primary-hover)] transition"
        >
          Back to Storefront
        </Link>
      </div>
    </main>
  );
};
