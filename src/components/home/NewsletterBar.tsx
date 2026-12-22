import React, { useState } from 'react';
import { useStore } from '@/context/StoreContext';
import { subscribeNewsletter } from '@/services';

export const NewsletterBar: React.FC = () => {
  const [email, setEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const { showToast } = useStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setStatusMessage('Please enter a valid email address.');
      return;
    }
    const result = await subscribeNewsletter(trimmed);
    const msg = result.alreadySubscribed
      ? 'You are already subscribed to demo updates.'
      : 'Subscribed! Welcome to Kids N Mom updates (Demo).';
    setStatusMessage(msg);
    showToast(msg, 'success');
    setEmail('');
  };

  return (
    <section className="py-10 sm:py-12 bg-[var(--color-soft)] border-t border-[var(--color-border)]">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 text-center">
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[var(--color-deep)]">
          Join the Kids N Mom Circle
        </h2>
        <p className="text-xs sm:text-sm text-[var(--color-deep-muted)] mt-2 mb-5">
          Be the first to hear about new muslin drops, restocks, and festive Mom &amp; Me launches.
        </p>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 max-w-lg mx-auto"
        >
          <label htmlFor="newsletter-email" className="sr-only">
            Email address
          </label>
          <input
            id="newsletter-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email address"
            className="flex-1 px-4 py-3 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] placeholder:text-[var(--color-deep-muted)] focus:outline-none focus:border-[var(--color-primary)]"
          />
          <button
            type="submit"
            className="px-6 py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer shrink-0"
          >
            Subscribe
          </button>
        </form>

        {statusMessage && (
          <p className="text-xs font-medium text-[var(--color-deep)] mt-3">{statusMessage}</p>
        )}
      </div>
    </section>
  );
};
