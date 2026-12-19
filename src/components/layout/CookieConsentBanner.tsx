import React, { useEffect, useState } from 'react';
import { Cookie } from 'lucide-react';
import { Link } from 'react-router-dom';

const COOKIE_CONSENT_KEY = 'knm_demo_v2_cookie_consent';

export const CookieConsentBanner: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    if (!saved) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const handleChoice = (choice: 'accepted' | 'declined') => {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, choice);
    }
    setVisible(false);
  };

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-40 bg-[var(--color-card)] border border-[var(--color-border)] rounded-2xl shadow-xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <Cookie className="w-5 h-5 text-[var(--color-primary)] shrink-0 mt-0.5" />
        <p className="text-xs text-[var(--color-deep)] leading-relaxed">
          We use local browser storage to save your demo shopping bag, wishlist, and preferences.{' '}
          <Link
            to="/policies/privacy"
            className="font-semibold underline underline-offset-2 hover:text-[var(--color-primary)]"
          >
            Privacy Policy
          </Link>
        </p>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => handleChoice('declined')}
          className="px-4 py-1.5 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:bg-[var(--color-bg)] transition cursor-pointer"
        >
          Decline
        </button>
        <button
          type="button"
          onClick={() => handleChoice('accepted')}
          className="px-5 py-1.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
        >
          Accept
        </button>
      </div>
    </div>
  );
};
