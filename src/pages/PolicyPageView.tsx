import React, { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/layout/Breadcrumb';
import { getPolicyPage, STORE_UPDATED_EVENT } from '@/services';
import type { PolicyPage } from '@/types/store';
import { usePageMeta } from '@/utils/usePageMeta';
import { NotFoundPage } from './NotFoundPage';

/*
 * IMPORTANT NOTE:
 * All policy documents loaded here originate from placeholder copy in src/data/pages.ts.
 * Final legal text (Privacy Policy, Terms & Conditions, Shipping, Return & Refund,
 * Exchange, and Cancellation policies) must be supplied and approved by the client.
 */

export const PolicyPageView: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [policy, setPolicy] = useState<PolicyPage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) {
      setPolicy(null);
      setLoading(false);
      return;
    }

    const load = () => {
      setLoading(true);
      void getPolicyPage(slug).then((data) => {
        setPolicy(data);
        setLoading(false);
      });
    };
    load();
    window.addEventListener(STORE_UPDATED_EVENT, load);
    return () => window.removeEventListener(STORE_UPDATED_EVENT, load);
  }, [slug]);

  usePageMeta(
    policy?.title ?? 'Store Policy',
    policy ? `${policy.title} for Kids N Mom (placeholder demo policy text).` : undefined
  );

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 animate-pulse space-y-4">
        <div className="h-24 rounded-2xl bg-[var(--color-card)]" />
        <div className="h-48 rounded-2xl bg-[var(--color-card)]" />
      </div>
    );
  }

  if (!policy) {
    return <NotFoundPage message="We could not find that policy page." />;
  }

  return (
    <div className="pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-4">
        <Breadcrumb
          items={[
            { label: 'Home', to: '/' },
            { label: 'Policies' },
            { label: policy.title },
          ]}
        />
      </div>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-6 sm:p-8 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--color-primary-soft)] text-[11px] font-semibold text-[var(--color-deep)]">
            <FileText className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            <span>Placeholder Policy Text — Final legal copy comes from the client</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            {policy.title}
          </h1>
          <p className="text-xs text-[var(--color-deep-muted)]">
            Last updated: {policy.lastUpdated}
          </p>
        </div>

        <div className="space-y-4">
          {policy.sections.map((sec) => (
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
      </section>
    </div>
  );
};
