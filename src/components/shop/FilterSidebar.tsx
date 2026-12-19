import React from 'react';
import { Check, X } from 'lucide-react';
import { ALL_SIZES } from '@/data/products';
import type { Category, ProductSize } from '@/types/store';

export interface ShopFilterDraft {
  inStock: boolean;
  outOfStock: boolean;
  minPrice: string;
  maxPrice: string;
  colours: string[];
  sizes: ProductSize[];
  categorySlug: string;
  subcategory: string;
}

interface FilterSidebarProps {
  draft: ShopFilterDraft;
  categories: Category[];
  availableColours: { name: string; hex: string }[];
  totalCount: number;
  activeFilterCount: number;
  onChange: (next: ShopFilterDraft) => void;
  onSelectCategory?: (slug: string) => void;
  onClearAll: () => void;
}

const PRICE_PRESETS = [
  { label: 'Under ₹1,000', min: '', max: '999' },
  { label: '₹1,000 – ₹2,000', min: '1000', max: '2000' },
  { label: '₹2,000+', min: '2000', max: '' },
];

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  draft,
  categories,
  availableColours,
  totalCount,
  activeFilterCount,
  onChange,
  onSelectCategory,
  onClearAll,
}) => {
  const toggleSize = (size: ProductSize) => {
    const exists = draft.sizes.includes(size);
    const sizes = exists ? draft.sizes.filter((s) => s !== size) : [...draft.sizes, size];
    onChange({ ...draft, sizes });
  };

  const toggleColour = (name: string) => {
    const exists = draft.colours.includes(name);
    const colours = exists
      ? draft.colours.filter((c) => c !== name)
      : [...draft.colours, name];
    onChange({ ...draft, colours });
  };

  const activeCategory = categories.find((c) => c.slug === draft.categorySlug);

  return (
    <div className="space-y-6 text-[var(--color-deep)]">
      {/* Refined By Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
        <div>
          <h2 className="font-display text-xl font-semibold text-[var(--color-deep)]">
            Refined by
          </h2>
          <p className="text-xs text-[var(--color-deep-muted)] mt-0.5">
            {totalCount} {totalCount === 1 ? 'product' : 'products'}
          </p>
        </div>

        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Clear all
          </button>
        )}
      </div>

      {/* Availability */}
      <div className="pb-5 border-b border-[var(--color-border)]">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-deep)] mb-3">
          Availability
        </h3>
        <div className="space-y-2.5 text-sm">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.inStock}
              onChange={(e) => onChange({ ...draft, inStock: e.target.checked })}
              className="w-4 h-4 accent-[var(--color-primary)] rounded cursor-pointer"
            />
            <span>In stock</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draft.outOfStock}
              onChange={(e) => onChange({ ...draft, outOfStock: e.target.checked })}
              className="w-4 h-4 accent-[var(--color-primary)] rounded cursor-pointer"
            />
            <span>Out of stock</span>
          </label>
        </div>
      </div>

      {/* Price */}
      <div className="pb-5 border-b border-[var(--color-border)]">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-deep)] mb-3">
          Price (₹)
        </h3>
        <div className="grid grid-cols-2 gap-2 mb-3">
          <div>
            <label htmlFor="filter-min-price" className="block text-[11px] text-[var(--color-deep-muted)] mb-1">
              Min
            </label>
            <input
              id="filter-min-price"
              type="number"
              min={0}
              placeholder="0"
              value={draft.minPrice}
              onChange={(e) => onChange({ ...draft, minPrice: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>
          <div>
            <label htmlFor="filter-max-price" className="block text-[11px] text-[var(--color-deep-muted)] mb-1">
              Max
            </label>
            <input
              id="filter-max-price"
              type="number"
              min={0}
              placeholder="5000"
              value={draft.maxPrice}
              onChange={(e) => onChange({ ...draft, maxPrice: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)]"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((preset) => {
            const active =
              draft.minPrice === preset.min && draft.maxPrice === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() =>
                  onChange({
                    ...draft,
                    minPrice: active ? '' : preset.min,
                    maxPrice: active ? '' : preset.max,
                  })
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-[var(--color-primary)] text-[var(--color-card)] border-[var(--color-primary)] font-semibold'
                    : 'bg-[var(--color-card)] text-[var(--color-deep)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Colour Swatches */}
      <div className="pb-5 border-b border-[var(--color-border)]">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-deep)] mb-3">
          Colour
        </h3>
        <div className="flex flex-wrap gap-2">
          {availableColours.map((col) => {
            const selected = draft.colours.includes(col.name);
            return (
              <button
                key={col.name}
                type="button"
                onClick={() => toggleColour(col.name)}
                aria-pressed={selected}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition cursor-pointer ${
                  selected
                    ? 'bg-[var(--color-primary-soft)] border-[var(--color-deep)] font-semibold'
                    : 'bg-[var(--color-card)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                }`}
              >
                <span
                  className="w-3.5 h-3.5 rounded-full border border-[var(--color-deep)]/25 flex items-center justify-center shrink-0"
                  style={{ backgroundColor: col.hex }}
                >
                  {selected && <Check className="w-2.5 h-2.5 text-[var(--color-deep)]" />}
                </span>
                <span>{col.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Size */}
      <div className="pb-5 border-b border-[var(--color-border)]">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-deep)] mb-3">
          Size
        </h3>
        <div className="grid grid-cols-3 gap-2">
          {ALL_SIZES.map((sz) => {
            const selected = draft.sizes.includes(sz);
            return (
              <button
                key={sz}
                type="button"
                onClick={() => toggleSize(sz)}
                aria-pressed={selected}
                className={`py-1.5 rounded-lg text-xs border transition cursor-pointer ${
                  selected
                    ? 'bg-[var(--color-primary)] text-[var(--color-card)] border-[var(--color-primary)] font-bold'
                    : 'bg-[var(--color-card)] text-[var(--color-deep)] border-[var(--color-border)] hover:border-[var(--color-primary)] font-medium'
                }`}
              >
                {sz}
              </button>
            );
          })}
        </div>
      </div>

      {/* Categories */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--color-deep)] mb-3">
          Categories
        </h3>
        <ul className="space-y-1.5 text-sm">
          <li>
            <button
              type="button"
              onClick={() =>
                onSelectCategory
                  ? onSelectCategory('all')
                  : onChange({ ...draft, categorySlug: '', subcategory: '' })
              }
              className={`w-full text-left px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                !draft.categorySlug || draft.categorySlug === 'all'
                  ? 'bg-[var(--color-primary-soft)] font-semibold text-[var(--color-deep)]'
                  : 'text-[var(--color-deep-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-deep)]'
              }`}
            >
              All Collections
            </button>
          </li>
          {categories.map((cat) => {
            const isActive = draft.categorySlug === cat.slug;
            return (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() =>
                    onSelectCategory
                      ? onSelectCategory(cat.slug)
                      : onChange({
                          ...draft,
                          categorySlug: isActive ? '' : cat.slug,
                          subcategory: '',
                        })
                  }
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                    isActive
                      ? 'bg-[var(--color-primary-soft)] font-semibold text-[var(--color-deep)]'
                      : 'text-[var(--color-deep-muted)] hover:bg-[var(--color-card)] hover:text-[var(--color-deep)]'
                  }`}
                >
                  {cat.name}
                </button>
              </li>
            );
          })}
        </ul>

        {activeCategory && activeCategory.subcategories.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--color-deep-muted)] mb-2">
              {activeCategory.name} Styles
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activeCategory.subcategories.map((sub) => {
                const active = draft.subcategory === sub;
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...draft,
                        subcategory: active ? '' : sub,
                      })
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] border transition cursor-pointer ${
                      active
                        ? 'bg-[var(--color-primary)] text-[var(--color-card)] border-[var(--color-primary)] font-semibold'
                        : 'bg-[var(--color-card)] text-[var(--color-deep)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
                    }`}
                  >
                    {sub}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
