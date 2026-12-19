import React, { useEffect, useState } from 'react';
import { Bell, X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { subscribeBackInStock } from '@/services';
import type { ProductSize } from '@/types/store';

interface NotifyMeModalProps {
  open: boolean;
  productId: string;
  productName: string;
  defaultSize: ProductSize;
  availableSizes: ProductSize[];
  colourName: string;
  onClose: () => void;
}

export const NotifyMeModal: React.FC<NotifyMeModalProps> = ({
  open,
  productId,
  productName,
  defaultSize,
  availableSizes,
  colourName,
  onClose,
}) => {
  const { showToast } = useStore();
  const [size, setSize] = useState<ProductSize>(defaultSize);
  const [contact, setContact] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (open) {
      setSize(defaultSize);
      setError(null);
      setSubmitted(false);
    }
  }, [open, defaultSize]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = contact.trim();
    const isEmail = val.includes('@') && val.includes('.');
    const isMobile = val.replace(/\D/g, '').length >= 10;
    if (!isEmail && !isMobile) {
      setError('Enter a valid email address or 10-digit mobile number.');
      return;
    }

    await subscribeBackInStock({
      productId,
      productName,
      size,
      colour: colourName,
      emailOrMobile: val,
    });
    setSubmitted(true);
    setError(null);
    showToast(`Saved restock alert for ${productName} (${size})`, 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--color-deep)]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Notify me when back in stock"
      onClick={onClose}
    >
      <div
        className="max-w-md w-full bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[var(--color-primary)]" />
            <h2 className="font-display text-xl font-semibold text-[var(--color-deep)]">
              Notify Me When Back in Stock
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {submitted ? (
            <div className="text-center space-y-3 py-2">
              <p className="text-sm font-semibold text-[var(--color-deep)]">
                Restock Alert Saved (Demo)
              </p>
              <p className="text-xs text-[var(--color-deep-muted)] leading-relaxed">
                We’ve saved your alert for <strong>{productName}</strong> ({colourName}, Size{' '}
                {size}). In the live store, you will receive an automatic alert on restock.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-6 py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <p className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
                Get notified when <strong className="text-[var(--color-deep)]">{productName}</strong>{' '}
                ({colourName}) is restocked.
              </p>

              <div>
                <label
                  htmlFor="notify-size"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                >
                  Preferred Size
                </label>
                <select
                  id="notify-size"
                  value={size}
                  onChange={(e) => setSize(e.target.value as ProductSize)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                >
                  {availableSizes.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="notify-contact"
                  className="block text-xs font-semibold text-[var(--color-deep)] mb-1.5"
                >
                  Email Address or Mobile Number
                </label>
                <input
                  id="notify-contact"
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="name@example.com or 9876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--color-card)] border border-[var(--color-border)] text-sm text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
                />
                {error && <p className="text-xs text-[var(--color-accent)] mt-1.5">{error}</p>}
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-sm font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
              >
                Notify Me
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
