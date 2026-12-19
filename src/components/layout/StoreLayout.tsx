import React from 'react';
import { Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { useStore } from '@/context/StoreContext';
import { CookieConsentBanner } from './CookieConsentBanner';
import { FloatingWidgets } from './FloatingWidgets';
import { Footer } from './Footer';
import { Header } from './Header';

export const StoreLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { settings, toasts } = useStore();
  const isMaintenance =
    Boolean(settings?.maintenanceMode) || settings?.storeAvailable === false;

  if (isMaintenance) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-deep)] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] p-8 sm:p-10 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] flex items-center justify-center">
            <Wrench className="w-7 h-7" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--color-deep-muted)]">
            Store Maintenance Mode
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[var(--color-deep)]">
            {settings?.brandName ?? 'Kids N Mom'}
          </h1>
          <p className="text-sm text-[var(--color-deep-muted)] leading-relaxed">
            {settings?.maintenanceMessage ||
              'We are refreshing our collection and will be back online shortly.'}
          </p>
          <div className="rounded-xl bg-[var(--color-bg)] p-4 text-xs text-[var(--color-deep-muted)] space-y-1">
            <p>Need urgent help? Contact us:</p>
            <p className="font-semibold text-[var(--color-deep)]">
              {settings?.contactPhone} · {settings?.contactEmail}
            </p>
          </div>
          <div className="pt-1">
            <Link
              to="/admin/login"
              className="inline-flex items-center justify-center px-5 py-2 rounded-full border border-[var(--color-border)] text-xs font-semibold text-[var(--color-deep)] hover:border-[var(--color-primary)]"
            >
              Store Owner Admin Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] text-[var(--color-deep)]">
      <Header />
      {/* Offset equals AnnouncementBar + Main Header + Desktop Category Row */}
      <main className="flex-1 pt-[88px] sm:pt-[100px] lg:pt-[140px]">
        {children}
      </main>
      <Footer />
      <CartDrawer />
      <FloatingWidgets />
      <CookieConsentBanner />

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs sm:max-w-sm"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="px-4 py-2.5 rounded-xl bg-[var(--color-deep)] text-[var(--color-card)] text-xs sm:text-sm font-medium shadow-lg border border-[var(--color-primary)]/40"
            >
              {toast.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
