import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Category } from '@/types/store';
import { FilterSidebar, type ShopFilterDraft } from './FilterSidebar';

interface MobileFilterDrawerProps {
  open: boolean;
  initialDraft: ShopFilterDraft;
  categories: Category[];
  availableColours: { name: string; hex: string }[];
  totalCount: number;
  activeFilterCount: number;
  onClose: () => void;
  onApply: (next: ShopFilterDraft) => void;
  onClearAll: () => void;
}

export const MobileFilterDrawer: React.FC<MobileFilterDrawerProps> = ({
  open,
  initialDraft,
  categories,
  availableColours,
  totalCount,
  activeFilterCount,
  onClose,
  onApply,
  onClearAll,
}) => {
  const [draft, setDraft] = useState<ShopFilterDraft>(initialDraft);

  useEffect(() => {
    if (open) {
      setDraft(initialDraft);
    }
  }, [open, initialDraft]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[var(--color-deep)]/45 backdrop-blur-[2px] lg:hidden flex items-end"
      role="dialog"
      aria-modal="true"
      aria-label="Filter products"
      onClick={onClose}
    >
      <div
        className="w-full max-h-[86vh] bg-[var(--color-card)] rounded-t-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--color-border)]">
          <span className="font-display text-xl font-semibold text-[var(--color-deep)]">
            Filter Products
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="p-1.5 rounded-full hover:bg-[var(--color-bg)] text-[var(--color-deep)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <FilterSidebar
            draft={draft}
            categories={categories}
            availableColours={availableColours}
            totalCount={totalCount}
            activeFilterCount={activeFilterCount}
            onChange={setDraft}
            onClearAll={() => {
              onClearAll();
              onClose();
            }}
          />
        </div>

        <div className="p-4 border-t border-[var(--color-border)] bg-[var(--color-bg)] flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onClearAll();
              onClose();
            }}
            className="flex-1 py-2.5 rounded-full border border-[var(--color-deep)] text-xs font-semibold text-[var(--color-deep)] cursor-pointer"
          >
            Clear All
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex-[2] py-2.5 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold hover:bg-[var(--color-primary-hover)] transition cursor-pointer"
          >
            Apply Filters
          </button>
        </div>
      </div>
    </div>
  );
};
