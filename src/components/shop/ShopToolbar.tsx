import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { ProductFilterParams } from '@/types/store';

export type DesktopCols = 2 | 3 | 4 | 5;
export type MobileCols = 1 | 2;

interface ShopToolbarProps {
  totalCount: number;
  activeFilterCount: number;
  desktopCols: DesktopCols;
  mobileCols: MobileCols;
  perPage: number;
  sortBy: NonNullable<ProductFilterParams['sortBy']>;
  onOpenMobileFilters: () => void;
  onChangeDesktopCols: (cols: DesktopCols) => void;
  onChangeMobileCols: (cols: MobileCols) => void;
  onChangePerPage: (perPage: number) => void;
  onChangeSort: (sort: NonNullable<ProductFilterParams['sortBy']>) => void;
}

const ColumnBarsIcon: React.FC<{ count: number }> = ({ count }) => (
  <span className="inline-flex items-center gap-[2px]" aria-hidden="true">
    {Array.from({ length: count }).map((_, idx) => (
      <span key={idx} className="w-[2.5px] h-3 rounded-[1px] bg-current" />
    ))}
  </span>
);

export const ShopToolbar: React.FC<ShopToolbarProps> = ({
  totalCount,
  activeFilterCount,
  desktopCols,
  mobileCols,
  perPage,
  sortBy,
  onOpenMobileFilters,
  onChangeDesktopCols,
  onChangeMobileCols,
  onChangePerPage,
  onChangeSort,
}) => {
  return (
    <div className="bg-[var(--color-card)] rounded-2xl border border-[var(--color-border)] px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Mobile Filter button + product count */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileFilters}
          className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--color-primary)] text-[var(--color-card)] text-xs font-bold cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[var(--color-card)] text-[var(--color-deep)] text-[10px] font-bold">
              {activeFilterCount}
            </span>
          )}
        </button>

        <span className="text-xs sm:text-sm text-[var(--color-deep-muted)]">
          <strong className="text-[var(--color-deep)] font-semibold">{totalCount}</strong>{' '}
          {totalCount === 1 ? 'item' : 'items'}
        </span>
      </div>

      {/* Right: View As + Items per page + Sort By */}
      <div className="flex flex-wrap items-center gap-2 sm:gap-4 ml-auto">
        {/* Mobile Grid Density (1 or 2 cols) */}
        <div className="flex md:hidden items-center gap-1">
          <span className="text-[11px] text-[var(--color-deep-muted)] mr-1">View:</span>
          {([1, 2] as MobileCols[]).map((cols) => (
            <button
              key={cols}
              type="button"
              onClick={() => onChangeMobileCols(cols)}
              aria-label={`View ${cols} column${cols > 1 ? 's' : ''}`}
              aria-pressed={mobileCols === cols}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                mobileCols === cols
                  ? 'bg-[var(--color-primary)] text-[var(--color-card)] border-[var(--color-primary)]'
                  : 'bg-[var(--color-card)] text-[var(--color-deep)] border-[var(--color-border)]'
              }`}
            >
              <ColumnBarsIcon count={cols} />
            </button>
          ))}
        </div>

        {/* Desktop Grid Density (2 to 5 cols) */}
        <div className="hidden md:flex items-center gap-1">
          <span className="text-xs text-[var(--color-deep-muted)] mr-1">View as:</span>
          {([2, 3, 4, 5] as DesktopCols[]).map((cols) => (
            <button
              key={cols}
              type="button"
              onClick={() => onChangeDesktopCols(cols)}
              aria-label={`View ${cols} columns per row`}
              aria-pressed={desktopCols === cols}
              className={`p-1.5 rounded-lg border transition cursor-pointer ${
                desktopCols === cols
                  ? 'bg-[var(--color-primary)] text-[var(--color-card)] border-[var(--color-primary)]'
                  : 'bg-[var(--color-card)] text-[var(--color-deep)] border-[var(--color-border)] hover:border-[var(--color-primary)]'
              }`}
            >
              <ColumnBarsIcon count={cols} />
            </button>
          ))}
        </div>

        {/* Items per page */}
        <div className="hidden sm:flex items-center gap-1.5">
          <label
            htmlFor="toolbar-per-page"
            className="text-xs text-[var(--color-deep-muted)] whitespace-nowrap"
          >
            Show:
          </label>
          <select
            id="toolbar-per-page"
            value={perPage}
            onChange={(e) => onChangePerPage(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-medium text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
          >
            {[8, 12, 16, 24].map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </select>
        </div>

        {/* Sort By */}
        <div className="flex items-center gap-1.5">
          <label
            htmlFor="toolbar-sort"
            className="text-xs text-[var(--color-deep-muted)] whitespace-nowrap hidden sm:inline"
          >
            Sort by:
          </label>
          <select
            id="toolbar-sort"
            value={sortBy}
            onChange={(e) =>
              onChangeSort(e.target.value as NonNullable<ProductFilterParams['sortBy']>)
            }
            className="px-2.5 py-1.5 rounded-lg bg-[var(--color-card)] border border-[var(--color-border)] text-xs font-medium text-[var(--color-deep)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="newest">Newest</option>
            <option value="popularity">Popularity</option>
          </select>
        </div>
      </div>
    </div>
  );
};
