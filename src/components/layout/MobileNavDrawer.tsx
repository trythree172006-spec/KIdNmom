import React, { useEffect, useState } from 'react';
import { ChevronDown, Heart, Package, Search, User, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '@/context/StoreContext';
import type { Section } from '@/types/store';

interface MobileNavDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenSearch: () => void;
  sections: Section[];
}

export const MobileNavDrawer: React.FC<MobileNavDrawerProps> = ({
  open,
  onClose,
  onOpenSearch,
  sections,
}) => {
  const { settings, wishlist } = useStore();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setExpandedId(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--color-deep)]/40 backdrop-blur-[2px] lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile menu"
      onClick={onClose}
    >
      <aside
        className="w-[84%] max-w-xs h-full bg-[var(--color-card)] text-[var(--color-deep)] shadow-xl flex flex-col overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <span className="font-display text-2xl font-semibold tracking-wide text-[var(--color-deep)]">
            {settings?.logoText ?? 'Kids N Mom'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-full hover:bg-[var(--color-bg)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-[var(--color-border)]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenSearch();
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--color-bg)] text-sm text-[var(--color-deep-muted)] cursor-pointer"
          >
            <Search className="w-4 h-4 text-[var(--color-deep)]" />
            <span>Search clothing…</span>
          </button>
        </div>

        <nav className="flex-1 px-5 py-4 space-y-5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-deep-muted)] mb-2.5">
              Sections
            </p>
            <ul className="space-y-1 text-sm font-medium">
              {sections.map((sec) => {
                const isExpanded = expandedId === sec.id;
                const cols = (sec.collections ?? []).filter((c) => c.enabled !== false);
                return (
                  <li key={sec.id} className="border-b border-[var(--color-border)]/60 pb-1 last:border-b-0">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/section/${sec.slug}`}
                        onClick={onClose}
                        className="flex-1 py-2 hover:text-[var(--color-primary)]"
                      >
                        {sec.name}
                      </Link>
                      {cols.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${sec.name} collections`}
                          onClick={() => setExpandedId(isExpanded ? null : sec.id)}
                          className="p-2 rounded-full hover:bg-[var(--color-bg)] cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      )}
                    </div>
                    {isExpanded && cols.length > 0 && (
                      <ul className="pl-3 pb-2 space-y-1.5 text-xs text-[var(--color-deep-muted)]">
                        {cols.map((col) => (
                          <li key={col.id}>
                            <Link
                              to={`/collections/${col.slug}`}
                              onClick={onClose}
                              className="block py-1 hover:text-[var(--color-deep)]"
                            >
                              {col.name}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-deep-muted)] mb-2.5">
              Highlights
            </p>
            <ul className="space-y-2 text-sm font-medium">
              <li>
                <Link to="/shop" onClick={onClose} className="block py-1 hover:text-[var(--color-primary)]">
                  Shop All
                </Link>
              </li>
              <li>
                <Link to="/collections/best-sellers" onClick={onClose} className="block py-1 hover:text-[var(--color-primary)]">
                  Best Sellers
                </Link>
              </li>
              <li>
                <Link to="/collections/new-arrivals" onClick={onClose} className="block py-1 hover:text-[var(--color-primary)]">
                  New Arrivals
                </Link>
              </li>
              <li>
                <Link to="/collections/sale-and-offers" onClick={onClose} className="block py-1 text-[var(--color-accent)] font-semibold">
                  Sale &amp; Offers
                </Link>
              </li>
            </ul>
          </div>

          <div className="pt-3 border-t border-[var(--color-border)] space-y-2.5 text-sm">
            <Link to="/wishlist" onClick={onClose} className="flex items-center gap-2.5 py-1">
              <Heart className="w-4 h-4" />
              <span>Wishlist ({wishlist.length})</span>
            </Link>
            <Link to="/account" onClick={onClose} className="flex items-center gap-2.5 py-1">
              <User className="w-4 h-4" />
              <span>My Account</span>
            </Link>
            <Link to="/track-order" onClick={onClose} className="flex items-center gap-2.5 py-1">
              <Package className="w-4 h-4" />
              <span>Track Order</span>
            </Link>
          </div>
        </nav>

        <div className="px-5 py-4 bg-[var(--color-bg)] text-xs text-[var(--color-deep-muted)] space-y-1">
          <p className="font-medium text-[var(--color-deep)]">Need assistance?</p>
          <p>{settings?.contactPhone}</p>
          <p>{settings?.contactEmail}</p>
        </div>
      </aside>
    </div>
  );
};
