import React, { useEffect, useState } from 'react';
import { ArrowUp, MessageCircle } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';

export const FloatingWidgets: React.FC = () => {
  const { settings } = useStore();
  const { pathname } = useLocation();
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowTop(window.scrollY > 360);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const whatsappDigits = (settings?.whatsappNumber ?? '910000000000').replace(/\D/g, '');
  const brandName = settings?.brandName ?? 'Kids N Mom';
  const whatsappUrl = `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
    `Hi ${brandName}! I would like assistance with an item on your store.`
  )}`;

  // On ProductDetailPage (/products/:slug), lift floating buttons above the mobile sticky bottom bar
  const hasMobileStickyBar =
    pathname.startsWith('/products/') || pathname.startsWith('/product/');

  return (
    <div
      className={`fixed right-4 z-30 flex flex-col items-center gap-2.5 ${
        hasMobileStickyBar ? 'bottom-20 lg:bottom-6' : 'bottom-5'
      }`}
    >
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Back to top"
          className="w-10 h-10 rounded-full bg-[var(--color-card)] border border-[var(--color-border)] text-[var(--color-deep)] shadow-md flex items-center justify-center hover:bg-[var(--color-bg)] transition cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      <a
        href={whatsappUrl}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
        title="Chat on WhatsApp (Demo)"
        className="w-11 h-11 rounded-full bg-[var(--color-deep)] text-[var(--color-card)] shadow-lg border border-[var(--color-primary)]/40 flex items-center justify-center hover:bg-[var(--color-primary)] transition"
      >
        <MessageCircle className="w-5 h-5" />
      </a>
    </div>
  );
};
